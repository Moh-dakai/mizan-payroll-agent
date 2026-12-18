/**
 * LIVE T3 ADAPTER — connects Mizan to Terminal 3 testnet/sandbox via `@terminal3/t3n-sdk`.
 *
 * When `T3_MODE=live` and `T3N_API_KEY` (or `T3N_SESSION_PRIVATE_KEY`) are present,
 * employee onboarding writes AES-256-GCM sealed blobs into the tenant's private KV map
 * (`z:<tid>:employees`) via the compiled `payroll_batch` (`wasm32-wasip2`) TEE contract,
 * and payroll validation / aggregation execute inside the TEE contract with real metered
 * T3N credits.
 *
 * When `T3_MODE` is not `live`, Mizan stays in offline mock enclave mode with zero network calls.
 */

import type { Environment, T3nClient, TenantClient } from "@terminal3/t3n-sdk";

const INITIAL_TESTNET_GRANT_BASE_UNITS = BigInt("20000000000");
const BASE_UNITS_PER_T3N = BigInt("1000000");
const CONTRACT_TAIL = "payroll_batch";
const CONTRACT_VERSION = process.env.MIZAN_PAYROLL_CONTRACT_VERSION ?? "0.1.0";

export interface T3ModeInfo {
  mode: "mock" | "live";
  env: Environment;
  baseUrl?: string;
  tenantDid?: string;
  orgDid?: string;
  agentDid?: string;
  contractName?: string;
  mapName?: string;
  reason: string;
}

export interface LiveSession {
  client: T3nClient;
  tenantClient: TenantClient;
  agentDid: string;
  tenantDid: string;
  orgDid: string;
}

export interface T3BatchProjection {
  code: string;
  basic_fils: number;
  housing_fils: number;
  allowances_fils: number;
  deductions_fils: number;
  visa_expiring: boolean;
  visa_expired: boolean;
  iban_valid: boolean;
}

export interface T3ValidateResult {
  headcount: number;
  valid: number;
  warnings: number;
  blocking: number;
  ok: boolean;
}

export interface T3AggregateResult {
  headcount: number;
  gross_fils: number;
  deductions_fils: number;
  net_fils: number;
  bank_fee_fils: number;
  employer_cost_fils: number;
}

export interface T3LiveUsageSnapshot {
  tenantDid: string;
  orgDid: string;
  agentDid: string;
  contractName: string;
  mapName: string;
  balanceBaseUnits: string;
  balanceFormatted: string;
  consumedBaseUnits: string;
  consumedFormatted: string;
  ledgerVersion: number;
  creditExhausted: boolean;
}

function resolveEnv(): Environment {
  const raw = (process.env.T3N_ENV ?? "testnet").trim().toLowerCase();
  if (raw === "production" || raw === "sandbox" || raw === "testnet") {
    return raw;
  }
  return "testnet";
}

function resolveSignerKey(): string | undefined {
  return (process.env.T3N_SESSION_PRIVATE_KEY ?? process.env.T3N_API_KEY)?.trim();
}

function didHex(did: string | undefined): string {
  if (!did) return "";
  return did.startsWith("did:t3n:") ? did.slice("did:t3n:".length) : did;
}

export function getT3Mode(): T3ModeInfo {
  const env = resolveEnv();
  if ((process.env.T3_MODE ?? "mock").trim().toLowerCase() !== "live") {
    return {
      mode: "mock",
      env,
      reason:
        "T3_MODE is not 'live' — running the offline mock enclave simulation with synthetic data and simulated credits.",
    };
  }
  const signerKey = resolveSignerKey();
  if (!signerKey) {
    return {
      mode: "mock",
      env,
      reason: "Live mode requested but T3N_API_KEY is missing — falling back to mock enclave.",
    };
  }

  const tenantDid = process.env.T3N_TENANT_DID?.trim();
  const tidHex = didHex(tenantDid);
  const contractName = tidHex
    ? `z:${tidHex}:${CONTRACT_TAIL}@${CONTRACT_VERSION}`
    : `tee:${CONTRACT_TAIL}@${CONTRACT_VERSION}`;
  const mapName = tidHex ? `z:${tidHex}:employees` : "z:nakhla-foods-demo:employees";

  return {
    mode: "live",
    env,
    baseUrl: process.env.T3N_BASE_URL?.trim(),
    tenantDid,
    orgDid: process.env.T3N_ORG_DID?.trim(),
    agentDid: process.env.T3N_AGENT_DID?.trim(),
    contractName,
    mapName,
    reason: `Connected to Terminal 3 ${env} TEE contract (${contractName}) with metered T3N credits.`,
  };
}

let cachedSessionPromise: Promise<LiveSession> | null = null;
let cachedSessionKey = "";

export async function ensureLiveSession(): Promise<LiveSession> {
  const mode = getT3Mode();
  const signerKey = resolveSignerKey();
  if (mode.mode !== "live" || !signerKey) {
    throw new Error(
      "Mizan live T3 adapter is not configured. Set T3_MODE=live and T3N_API_KEY (plus optional T3N_ENV, T3N_ORG_DID, T3N_TENANT_DID, T3N_AGENT_DID).",
    );
  }

  const cacheKey = `${mode.env}|${mode.baseUrl ?? ""}|${signerKey.slice(0, 10)}`;
  if (cachedSessionPromise && cachedSessionKey === cacheKey) {
    return cachedSessionPromise;
  }

  cachedSessionKey = cacheKey;
  cachedSessionPromise = (async () => {
    const sdk = await import("@terminal3/t3n-sdk");
    sdk.setEnvironment(mode.env);
    const baseUrl = mode.baseUrl || sdk.NODE_URLS[mode.env];
    const address = sdk.eth_get_address(signerKey);

    const client = new sdk.T3nClient({
      baseUrl,
      trustAnchor: await sdk.fetchTrustedManifest(mode.env, { baseUrl }),
      wasmComponent: await sdk.loadWasmComponent(),
      handlers: {
        EthSign: sdk.metamask_sign(address, undefined, signerKey),
      },
    });

    await client.handshake();
    const authDid = String(await client.authenticate(sdk.createEthAuthInput(address)));
    const tenantDid = process.env.T3N_TENANT_DID || authDid;

    const tenantClient = new sdk.TenantClient({
      t3n: client,
      baseUrl,
      environment: mode.env,
      tenantDid,
    });

    return {
      client,
      tenantClient,
      tenantDid,
      orgDid: process.env.T3N_ORG_DID || tenantDid,
      agentDid: process.env.T3N_AGENT_DID || authDid,
    };
  })().catch((err) => {
    cachedSessionPromise = null;
    const message = err instanceof Error ? err.message : "unknown error";
    throw new Error(`Live T3 session failed: ${message}`);
  });

  return cachedSessionPromise;
}

export async function t3StoreEmployeeRecord(
  code: string,
  sealed: string,
): Promise<{ stored: boolean; key: string; contractName: string }> {
  const session = await ensureLiveSession();
  const res = (await session.tenantClient.contracts.execute(CONTRACT_TAIL, {
    version: CONTRACT_VERSION,
    functionName: "store-record",
    input: { employee: { code, sealed } },
  })) as { stored: boolean; key: string };

  return {
    ...res,
    contractName: `z:${didHex(session.tenantDid)}:${CONTRACT_TAIL}@${CONTRACT_VERSION}`,
  };
}

export async function t3ValidateBatch(
  records: T3BatchProjection[],
): Promise<T3ValidateResult> {
  const session = await ensureLiveSession();
  return (await session.tenantClient.contracts.execute(CONTRACT_TAIL, {
    version: CONTRACT_VERSION,
    functionName: "validate-batch",
    input: { records },
  })) as T3ValidateResult;
}

export async function t3AggregateBatch(
  records: T3BatchProjection[],
): Promise<T3AggregateResult> {
  const session = await ensureLiveSession();
  return (await session.tenantClient.contracts.execute(CONTRACT_TAIL, {
    version: CONTRACT_VERSION,
    functionName: "aggregate-batch",
    input: { records },
  })) as T3AggregateResult;
}

function formatBaseUnits(units: bigint): string {
  const whole = units / BASE_UNITS_PER_T3N;
  const frac = units % BASE_UNITS_PER_T3N;
  if (frac === BigInt(0)) return whole.toString();
  return `${whole}.${frac.toString().padStart(6, "0").replace(/0+$/, "")}`;
}

export async function t3GetLiveUsage(): Promise<T3LiveUsageSnapshot | null> {
  const mode = getT3Mode();
  if (mode.mode !== "live") return null;

  const session = await ensureLiveSession();
  const usage = await session.tenantClient.token.getUsage({ limit: 10 });
  const available = BigInt(usage.balance.available ?? 0);
  const initialGrant = BigInt(
    process.env.T3N_INITIAL_GRANT_BASE_UNITS ?? INITIAL_TESTNET_GRANT_BASE_UNITS,
  );
  const consumed = initialGrant > available ? initialGrant - available : BigInt(0);
  const tid = didHex(session.tenantDid);

  return {
    tenantDid: session.tenantDid,
    orgDid: session.orgDid,
    agentDid: session.agentDid,
    contractName: `z:${tid}:${CONTRACT_TAIL}@${CONTRACT_VERSION}`,
    mapName: `z:${tid}:employees`,
    balanceBaseUnits: available.toString(),
    balanceFormatted: formatBaseUnits(available),
    consumedBaseUnits: consumed.toString(),
    consumedFormatted: formatBaseUnits(consumed),
    ledgerVersion: usage.balance.version,
    creditExhausted: Boolean(usage.balance.credit_exhausted),
  };
}
