# Mizan - live T3 evidence log (2026-12-19)

All timestamps UTC. Production base URL: `https://mizan-payroll-agent.vercel.app`.

## 1. Local verification (before live smoke)

```
cd terminal3-agent-challenge/mizan
npm run lint     # clean, 0 errors / 0 warnings
npm run build    # passes (Next.js 16.5.3); / and /dashboard prerendered, APIs dynamic
npm run test     # not defined - project has no automated test script
```

## 2. Live state before the smoke test

`GET /api/health` and `GET /api/traction`:

- `mode: "live"`, `t3Env: "testnet"`, `seal: "aes-256-gcm"`.
- 11 unique DIDs: org `did:t3n:96cb3ddf1125185e23248a29500a9a54441f89a0`, agent
  `did:t3n:dfafb1fb708d6090013d13b93047244d4ddc1e85`, tenant
  `did:t3n:e16800263855598ab91850faaa55f88111d64783`, 8 employee DIDs (`did:t3n:zc80…`, etc.).
- Contract `z:e16800263855598ab91850faaa55f88111d64783:payroll_batch@0.1.0`, map
  `z:e16800263855598ab91850faaa55f88111d64783:employees`.
- `t3Live`: consumed `1,790.623904` T3N, balance `18,209.376096`, ledgerVersion `11`.
- In-app counters: creditsUsed `105`, payrollRunsPaid `2` / total `2`, auditEvents `22`,
  totalNetPaidFils `28,780,000` (AED 287,800.00), lastActivityAt `2026-11-12T10:00:00.000Z`
  (seeded demo history).
- Hosts allowlisted: `bank-sandbox.mizan.example`, `wps-sandbox.mizan.example`,
  `notify-sandbox.mizan.example`; 5 active scopes; 2 contracts.

Known defect at this point: `/api/traction` returned `demoData: false` in live mode even though
the workspace org is fictional, and the disclaimer did not mention testnet/demo org/ephemeral
state. Fixed in commit `c5faffc` (`demoData: true`, `dataSource: "synthetic-demo-org"`, new
disclaimer).

## 3. Live smoke test (run by the assistant during submission prep)

These POSTs executed against the shared production demo instance and temporarily changed its
state. Because the Vercel store is ephemeral (`/tmp`), the later redeploy reset the in-app
counters to seed values; the T3N ledger persisted.

```powershell
$b = "https://mizan-payroll-agent.vercel.app"
Invoke-RestMethod -Method Post -Uri "$b/api/agent/chat" -ContentType "application/json" `
  -Body '{"message":"Run this month'\''s payroll"}'
Invoke-RestMethod -Method Post -Uri "$b/api/agent/approve" -ContentType "application/json" `
  -Body '{"runId":"PR-2026-12"}'
```

Observed:

- **Chat** created pending run `PR-2026-12`:
  - gross AED 144,400.00, net AED 143,900.00, bank fee AED 16.00, employer cost AED 144,416.00;
  - 8/8 employees validated; warning for Ravi Menon (`EMP-006`) - visa expiring;
  - audit: `payroll.validate` then
    `contract.invoke target=payroll_batch.computeBatch host=z:e16800263855598ab91850faaa55f88111d64783:payroll_batch@0.1.0 credits=6 outcome=ok`;
  - app response contained aggregate figures and placeholder tokens only (no raw IBAN/salary/email).
- **Approve** marked `PR-2026-12` paid:
  - sandbox transfer ref `TX-941d726d…`, WPS ref `WPS-889b6f`, payslips/notify simulated;
  - audit adds `contract.invoke target=payroll_batch.executeBatch host=tee:payroll_batch@0.1.0 credits=3 outcome=ok`,
    `bank.transfer` (sandbox), `wps.submit` (sandbox).
- **State after the two calls:**

| Field | Before | After |
| --- | --- | --- |
| `t3Live.consumedFormatted` | 1,790.623904 | **1,850.791369** (+60.167465) |
| `t3Live.balanceFormatted` | 18,209.376096 | **18,149.208631** (-60.167465) |
| `t3Live.ledgerVersion` | 11 | **13** |
| `payrollRunsPaid / total` | 2 / 2 | **3 / 3** |
| `auditEvents` | 22 | **27** |
| `creditsUsed` (in-app audit weights) | 105 | **122** (+17 = 4 validate + 6 compute + 3 execute + 2 bank + 2 WPS) |
| `totalNetPaidFils` | 28,780,000 | **43,170,000** (AED 431,700.00, sandbox) |

Interpretation: the T3N ledger moved by 60.167465 testnet credits and advanced two ledger versions
during the live session; the registry-hosted contract call is visible in the audit trail and
returned aggregate-only results. Bank/WPS refs are sandbox and no real money moved. The two credit
numbers measure different things (network-metered T3N vs in-app audit weights).

## 4. Honesty fix deploy and cold-start observation

Commit `c5faffc` (README live status, contracts wording, `/api/traction` honesty fix) was pushed
and redeployed by Vercel. Polling `/api/traction`:

```
09:40:02Z  dataSource=(absent)               demoData=false consumed=1850.791369 ledger=13
           runsPaid=2/2 audit=22 creditsUsed=105
09:40:24Z  dataSource=synthetic-demo-org     demoData=true  consumed=1850.791369 ledger=13
           runsPaid=2/2 audit=22 creditsUsed=105
```

The redeploy cold-started the serverless function: the in-app counters returned to seed values
(2/2 paid, 22 audit events, 105 credits, AED 287,800.00) while the **T3N ledger stayed at
1,850.791369 consumed / 18,149.208631 remaining / ledger v13**. This confirms (a) the honesty
fix is live and (b) in-app JSON counters are ephemeral on Vercel while the T3N ledger is durable.

Snapshot captured at **2026-12-19T09:40:57Z**:

- [`traction-snapshot-2026-12-19.json`](traction-snapshot-2026-12-19.json) - full payload:
  `mode: "live"`, `t3Env: "testnet"`, `demoData: true`, `dataSource: "synthetic-demo-org"`,
  `orgName: "Nakhla Foods Trading LLC"`, 11 DIDs, 8 employees, 1 org, 2/2 paid runs, 1 off-cycle
  payment, 22 audit events, 105 in-app credits, `totalNetPaidFils: 28780000`, 5 active scopes,
  2 contracts, 3 sandbox hosts, `lastActivityAt: "2026-11-12T10:00:00.000Z"` (seeded),
  `t3Live: { tenantDid: did:t3n:e168…4783, orgDid: did:t3n:96cb…89a0,
  agentDid: did:t3n:dfaf…1e85, contractName: z:e168…:payroll_batch@0.1.0,
  mapName: z:e168…:employees, balanceBaseUnits: "18149208631",
  balanceFormatted: "18149.208631", consumedBaseUnits: "1850791369",
  consumedFormatted: "1850.791369", ledgerVersion: 13, creditExhausted: false }`.
- [`health-snapshot-2026-12-19.json`](health-snapshot-2026-12-19.json) - `status: "ok"`,
  `app: "mizan"`, `mode: "live"`, `t3Env: "testnet"`, contract/map above, `seal: "aes-256-gcm"`,
  8 employees, 22 audit events.
- `GET /api/state` at the same time: `mode: "live"`, `demoData: true`.
- `GET /dashboard`: HTTP 200.

## 5. Honestly not verified / open gaps

- Mainnet/production T3 contracts, real bank/WPS integrations and real funds were **not** used.
- The workspace org is fictional (Nakhla Foods) with synthetic employees; no real SME has been
  onboarded, so T3N usage is testnet demo usage under the demo tenant's DIDs.
- No automated test suite exists (`npm run lint` + `npm run build` + manual/live smoke only).
- The Rust/WIT source in `contracts/` could not be compiled in this workspace (no Rust toolchain);
  the exact binary provenance of the registered testnet contract is not reproducible from the
  repo alone.
- The Vercel JSON store in `/tmp` is ephemeral and single-instance; in-app counters reset on cold
  starts (observed). Use `MIZAN_DATA_DIR` with persistent storage for real users.
- The optional LLM path was not exercised (no key); chat routing is deterministic.

## 6. Reproduce the read-only checks

```powershell
$b = "https://mizan-payroll-agent.vercel.app"
Invoke-RestMethod "$b/api/health"
Invoke-RestMethod "$b/api/traction"
Invoke-RestMethod "$b/api/state"
(Invoke-WebRequest "$b/dashboard").StatusCode
```

Full live smoke (POST chat/approve) will consume real testnet T3N credits from the configured
tenant and mutate the current serverless instance's demo state; do it only with the owner's
consent.
