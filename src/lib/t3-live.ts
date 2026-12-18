/**
 * LIVE T3 ADAPTER — reference skeleton only.
 *
 * This module is intentionally NOT wired into the default request flow. The
 * offline demo runs a mock enclave simulation (AES-256-GCM sealed records in
 * `data/mizan.json`, simulated credits). Live mode requires a T3 account, API
 * key and credits, Rust/WASI-Preview-2 builds of the contracts, and allowlisted
 * bank/payroll partners. None of that was available in the build environment,
 * so the code below has NOT been executed against a real T3n node.
 *
 * The SDK is loaded with a dynamic import so the default offline build is not
 * coupled to the SDK's WASM or native dependencies.
 */

export interface T3ModeInfo {
  mode: "mock" | "live";
  reason: string;
}

export function getT3Mode(): T3ModeInfo {
  if ((process.env.T3_MODE ?? "mock").toLowerCase() !== "live") {
    return {
      mode: "mock",
      reason:
        "T3_MODE is not 'live' — running the offline mock enclave simulation with synthetic data and simulated credits.",
    };
  }
  const missing = ["T3N_API_KEY", "T3N_ORG_DID"].filter((k) => !process.env[k]);
  if (missing.length > 0) {
    return {
      mode: "mock",
      reason: `Live mode requested but ${missing.join(", ")} missing — falling back to mock enclave.`,
    };
  }
  return {
    mode: "live",
    reason:
      "T3_MODE=live with T3N_API_KEY and T3N_ORG_DID present. Live adapter is a reference skeleton and is not exercised by this offline build.",
  };
}

export interface LiveSession {
  client: unknown;
  agentDid: string;
  tenantDid: string;
}

/**
 * Establish a live T3n session (handshake + Ethereum auth -> DID).
 *
 * LLM-free and offline-safe: calling this without the live environment throws
 * a clear configuration error before any network or WASM work happens.
 *
 * LIVE WORKFLOW (documented, not exercised here):
 * 1. `ensureLiveSession()` — load WASM, fetch the trusted manifest, handshake
 *    and authenticate to obtain the agent DID.
 * 2. Create the tenant private KV map `z:<tid>:employees` via the SDK's tenant
 *    maps namespace and write each AES-256-GCM sealed employee record.
 * 3. Register the compiled Rust contracts (`employee_vault@0.1.0`,
 *    `payroll_batch@0.1.0`) with the tenant contracts namespace, and publish
 *    their agent descriptors.
 * 4. Grant scoped, revocable member delegations from the founder DID to the
 *    agent DID for `employee.onboard`, `payroll.validate`,
 *    `payroll.compute`, `payroll.execute`, `payslips.dispatch`.
 * 5. Allowlist outbound hosts (`bank-sandbox`, `wps-sandbox`, `notify-sandbox`)
 *    so the enclave can only call those destinations, with placeholders in
 *    outbound payloads.
 * 6. Execute via `executeAndDecode` and surface only aggregates, placeholders
 *    and audit events to the UI. Real credits are metered per call.
 */
export async function ensureLiveSession(): Promise<LiveSession> {
  const required = [
    "T3_MODE=live",
    "T3N_API_KEY",
    "T3N_ORG_DID",
    "T3N_TENANT_DID",
    "T3N_AGENT_DID",
    "MIZAN_VAULT_WASM",
    "MIZAN_PAYROLL_WASM",
  ];
  const missing: string[] = [];
  if ((process.env.T3_MODE ?? "").toLowerCase() !== "live") missing.push("T3_MODE=live");
  for (const key of [
    "T3N_API_KEY",
    "T3N_ORG_DID",
    "T3N_TENANT_DID",
    "T3N_AGENT_DID",
    "MIZAN_VAULT_WASM",
    "MIZAN_PAYROLL_WASM",
  ]) {
    if (!process.env[key]) missing.push(key);
  }
  if (missing.length > 0) {
    throw new Error(
      `Mizan live T3 adapter is not configured. Missing: ${required
        .filter((r) => missing.includes(r) || missing.includes(r.split("=")[0]))
        .join(", ")}. Live mode additionally needs compiled Rust/WASM contracts ` +
        `(payroll_batch, employee_vault) built for wasm32-wasip2, a T3 account with ` +
        `credits, and allowlisted bank/WPS partners. Use the default offline mock ` +
        `enclave, or provision the environment described in README.md.`,
    );
  }

  try {
    const sdk = await import("@terminal3/t3n-sdk");

    const wasmComponent = await sdk.loadWasmComponent();
    // NOTE: in a real integration this key is the wallet key registered with the
    // T3 account (kept server-side, never shipped to the browser). T3N_API_KEY is
    // mapped here only for the skeleton's env contract.
    const privateKey = process.env.T3N_SESSION_PRIVATE_KEY ?? process.env.T3N_API_KEY;
    if (!privateKey) throw new Error("Missing session signer key");
    const address = sdk.eth_get_address(privateKey);
    const baseUrl = process.env.T3N_BASE_URL;

    const client = new sdk.T3nClient({
      ...(baseUrl ? { baseUrl } : {}),
      trustAnchor: await sdk.fetchTrustedManifest(
        "sandbox",
        baseUrl ? { baseUrl } : undefined,
      ),
      wasmComponent,
      handlers: {
        EthSign: sdk.metamask_sign(address, undefined, privateKey),
      },
    });

    await client.handshake();
    const did = await client.authenticate(sdk.createEthAuthInput(address));

    return {
      client,
      agentDid: did ? String(did) : (process.env.T3N_AGENT_DID ?? ""),
      tenantDid: process.env.T3N_TENANT_DID ?? "",
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : "unknown error";
    throw new Error(
      `Live T3 session failed: ${message}. This adapter is an unverified reference skeleton; ` +
        `the offline mock enclave remains the supported path in this build.`,
    );
  }
}
