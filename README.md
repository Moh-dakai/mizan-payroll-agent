# Mizan (ميزان) — Confidential SME payroll & HR agent on T3

> **Demo honesty (updated 2026-12-19):** the workspace org is a **fictional Dubai SME** (Nakhla
> Foods, 8 synthetic employees) and bank/WPS payouts stay **sandboxed** — no real money moves.
> The deployed app runs in **live T3 testnet mode**: employee records are sealed and written to a
> real tenant private KV map, and payroll validate/aggregate calls execute against a registered
> `payroll_batch@0.1.0` TEE contract with **metered T3N credits** (verified live: 1,850.79 T3N
> credits consumed, ledger v13). Local default mode remains an offline mock enclave with simulated
> credits. In-app credit counters are audit-weighted demo values; the durable live signal is the
> T3N ledger shown on `/dashboard`. On Vercel the JSON store lives in `/tmp` and is ephemeral, so
> in-app counters can reset between cold starts.

## Live Deployment

- **Live App (Vercel):** https://mizan-payroll-agent.vercel.app
- **Public Traction Dashboard:** https://mizan-payroll-agent.vercel.app/dashboard
- **Public APIs:** https://mizan-payroll-agent.vercel.app/api/traction · https://mizan-payroll-agent.vercel.app/api/health
- **T3 `testnet` Live TEE Proof (`ledger v15`):**
  - **Tenant DID:** `did:t3n:e16800263855598ab91850faaa55f88111d64783`
  - **Organisation DID:** `did:t3n:96cb3ddf1125185e23248a29500a9a54441f89a0`
  - **Agent DID:** `did:t3n:dfafb1fb708d6090013d13b93047244d4ddc1e85`
  - **Deployed `wasm32-wasip2` Contract:** `z:e16800263855598ab91850faaa55f88111d64783:payroll_batch@0.1.0` (`contract_id: 1317`)
  - **Private KV Map:** `z:e16800263855598ab91850faaa55f88111d64783:employees`
  - **Metered T3N Credits:** `1,910.958834 T3N` consumed (`18,089.041166 T3N` remaining)
- **Submission Pack & Demo Recording:** [`submission/README.md`](submission/README.md) · [`submission/Mizan-Demo-Walkthrough.webm`](submission/Mizan-Demo-Walkthrough.webm) · [`submission/x-post.md`](submission/x-post.md)
- **Live T3 mode:** `testnet` · tenant `did:t3n:e16800263855598ab91850faaa55f88111d64783` ·
  contract `z:e16800263855598ab91850faaa55f88111d64783:payroll_batch@0.1.0` ·
  private map `z:e16800263855598ab91850faaa55f88111d64783:employees`
- **T3N metering (2026-12-19):** 1,850.791369 testnet credits consumed, 18,149.208631 remaining,
  ledger v13. Live validate/aggregate calls verified via the agent chat audit trail.
- **Caveats:** synthetic demo org, sandboxed bank/WPS payouts, testnet only, and ephemeral
  `/tmp` state on Vercel (see [Submission pack](#submission-pack-terminal-3-agent-challenge)).

## Submission pack (Terminal 3 Agent Challenge)

See [`submission/`](submission/README.md) for the submission summary, live evidence log,
captured traction snapshot and X post drafts.

Mizan is a payroll and HR agent for **Nakhla Foods Trading LLC**, a fictional Dubai SME with 8
employees. The founder talks to an AI agent that validates, computes and executes payroll without
the AI ever seeing employee IBANs, Emirates IDs, salaries, visa expiry dates, contract end dates
or emails. Sensitive fields are sealed with AES-256-GCM as per-record blobs; the agent and the
optional LLM only ever see directory metadata, aggregate totals, audit summaries and placeholder
keys such as `{{EMP-001.iban}}`. Every payout needs founder approval, delegation scopes are
revocable, and outbound calls only reach allowlisted hosts.

## The problem

SME payroll in the UAE is high-trust, high-friction work: WPS submissions, visa expiry tracking,
off-cycle reimbursements, salary confidentiality, and a founder who must approve payouts. Handing
that to a general-purpose AI agent creates an obvious problem — the agent would need to ingest
salaries and IBANs to be useful.

Mizan resolves that with a sealed enclave model: the agent orchestrates placeholders and
aggregates, the enclave resolves values, and the founder keeps approval authority.

## How T3 is the hero

| T3 primitive | How Mizan uses it | Where |
| --- | --- | --- |
| **DIDs** | Organisation DID, Mizan agent DID and one DID per employee (`did:t3n:z` + 40 hex in mock mode) | `src/lib/ids.ts`, header/Team/Delegation |
| **Scoped, revocable member delegation** | 5 scopes granted founder → agent: `payroll.validate`, `payroll.compute`, `payroll.execute`, `employee.onboard`, `payslips.dispatch`. Revoking `payroll.execute` blocks payouts and off-cycle payments before any transfer and writes a blocked audit event | `src/lib/enclave.ts`, Delegation tab |
| **Private KV maps** | Employee records stored in the tenant-private map `z:nakhla-foods-demo:employees` as sealed blobs (AES-256-GCM) | `src/lib/config.ts`, `src/lib/crypto.ts`, `contracts/` |
| **TEE contracts** | `employee_vault@0.1.0` (`storeRecord`, `check`, `aggregate`) and `payroll_batch@0.1.0` (`validateBatch`, `computeBatch`, `executeBatch`) | `src/lib/config.ts`, `contracts/` |
| **Placeholders** | Payroll lines, off-cycle batches, sanitized LLM context and audit entries carry keys like `{{EMP-001.iban}}`, `{{EMP-001.net}}`, `{{EMP-001.visa}}`; values are resolved only inside the enclave | `src/lib/types.ts`, `src/lib/agent.ts` |
| **Allowlisted hosts** | Outbound destinations limited to three sandbox hosts: bank, WPS and notification | `src/lib/config.ts`, Agent right-hand panel, Delegation tab |
| **Metered credits** | Every sensitive action consumes credits (simulated in mock mode, metered by the network in live mode); totals roll up to stats and the traction dashboard | `src/lib/enclave.ts`, `/api/traction` |
| **Human-in-the-loop** | Computed payroll sits `pending_approval` until the founder clicks Approve (in chat or Payroll tab) | `src/lib/agent.ts`, `src/lib/enclave.ts` |
| **Public traction** | `/dashboard` + `/api/traction` expose only aggregate, public-safe counters | `src/app/dashboard/page.tsx`, `src/app/api/traction/route.ts` |

## Architecture

```
┌────────────────────────── Browser (Next.js client components) ─────────────────────────┐
│  Workspace tabs: Agent · Payroll · Team · Audit · Delegation      /dashboard (public)  │
│  - chat + tool traces + approval cards        - sanitized context panel                 │
│  - placeholder tables (no raw values)         - traction board (8s polling)             │
└───────────────────────────────▲─────────────────────────────────────────────────────────┘
                                │ JSON (no sealed blobs, no raw private fields)
┌───────────────────────────────┴─────────────────────────────────────────────────────────┐
│  Next.js route handlers (Node runtime)                                                  │
│  /api/state  /api/health  /api/agent/chat  /api/agent/approve  /api/agent/payslips       │
│  /api/employees  /api/delegations/toggle  /api/payroll/[id]/wps  /api/traction           │
└───────────────┬──────────────────────────────┬────────────────────────────┬─────────────┘
                │                              │                            │
        ┌───────▼────────┐            ┌────────▼─────────┐         ┌────────▼─────────┐
        │  agent.ts      │            │  enclave.ts      │         │  appstate.ts     │
        │  intent router │──helpers──▶│  mock TEE:       │────────▶│  AppState DTO    │
        │  deterministic │            │  validate/compute│         │  sanitized.ts    │
        │  + optional LLM│            │  approve/offcycle│         │  (leak guard)    │
        └───────┬────────┘            │  WPS export      │         └────────┬─────────┘
                │                     └────────┬─────────┘                  │
                │                              │ seal/open (AES-256-GCM)    │
                │                     ┌────────▼─────────┐                  │
                │                     │  crypto.ts       │                  │
                │                     │  data/vault.key  │                  │
                │                     └────────┬─────────┘                  │
                │                              │                            │
        ┌───────▼──────────────────────────────▼────────────────────────────▼─────────┐
        │  store.ts  →  data/mizan.json  (JSON DB, auto-seeded if missing)            │
        │  employees[].sealed = "sealed:v1:<base64(iv|tag|ciphertext)>"               │
        └──────────────────────────────────────────────────────────────────────────────┘
```

- **Routing:** deterministic intent router handles all payroll intents and never calls an LLM.
  If `LLM_API_KEY` is configured, only unmatched/general chat is forwarded with the sanitized
  context and the last 6 messages.
- **Leak guard:** `buildSanitizedContext` asserts the serialized context contains no raw IBAN,
  Emirates ID, email, sealed blob or stored sealed payload before returning it.
- **Audit:** every enclave, agent, founder and sandbox-bank action appends an audit event with
  placeholder keys, host, ref, outcome, credits and a detail string that never contains a value.

## What works offline vs live T3 mode

| Capability | Offline mock mode (default) | Live T3 mode (deployed) |
| --- | --- | --- |
| Payroll validate/compute | Yes — mock enclave logic in `src/lib/enclave.ts` | **Wired**: `t3ValidateBatch` / `t3AggregateBatch` execute in the registered `payroll_batch@0.1.0` TEE contract and return aggregate totals only |
| Founder approval / execute | Local state machine + sandbox bank/WPS | Same local gate; payouts still go to sandbox hosts (no real money) |
| Sealing | Real AES-256-GCM per-record sealing in `data/mizan.json` | Sealed blobs written to the tenant private KV map via `store-record` |
| Credits | **Simulated** audit weights per action | Metered by T3n per contract call (T3N ledger shown on `/dashboard`) |
| DIDs | Mock `did:t3n:z` + SHA-256 prefix | Real authenticated T3n DIDs (org, agent, tenant + per-employee DIDs) |
| Delegation | Real state machine (revoke blocks execution) in local DB | Still the local state machine; on-chain scoped member delegations not wired |
| Bank/WPS/notify | Fake refs, sandbox host names, no network calls | Allowlisted sandbox hosts; no real payouts |
| Contracts | Reference source in `contracts/` | `payroll_batch@0.1.0` (wasm32-wasip2) registered and called on T3 testnet |
| LLM | Deterministic router; optional OpenAI-compatible call not exercised | Same, plus live context |
| Traction dashboard | Works with simulated credits | Shows live T3N ledger usage + demo-org counters |
| Persistence | Local `data/mizan.json` | Vercel `/tmp` — ephemeral per instance; counters can reset |

`getT3Mode()` reports `live` only when `T3_MODE=live` and a signer key (`T3N_API_KEY` or
`T3N_SESSION_PRIVATE_KEY`) is present; without them the app falls back to the mock enclave. In
live mode `src/lib/enclave.ts` calls `t3StoreEmployeeRecord` (onboard), `t3ValidateBatch` and
`t3AggregateBatch` (payroll compute) through the authenticated T3n session, while `approvePayroll`
and `createOffCycle` keep the local founder gate and route payouts to sandbox hosts. `t3GetLiveUsage()`
reads the tenant token ledger for the dashboard. Seeding uses `skipLiveT3: true` so demo seeding
never burns credits. See `contracts/README.md` for the Rust/WIT build and registration workflow.

## Quick start

Requires Node 24 / npm 11 (works on the Windows PowerShell environment used to build it).

```powershell
npm install
npm run dev
# open http://localhost:3000
```

No environment variables are needed. On first request the app creates:

- `data/vault.key` — random 32-byte AES-256-GCM key, base64, mode 0600 (gitignored)
- `data/mizan.json` — seeded synthetic DB (gitignored)

Delete the `data/` folder to reset to a pristine seed on the next launch. Production check:

```powershell
npm run lint
npm run build
npm run start -- -p 3900   # or another free port
```

Optional env: copy `.env.example` to `.env.local` (T3 live settings, vault key override, LLM key).

## 90-second demo script

1. **Open the Agent tab.** Point out the greeting, the "Mock enclave" badge, and the right-hand
   **"What the AI can see"** panel: directory metadata, totals and `{{EMP-001.iban}}`-style
   placeholders — no salaries, no IBANs, no Emirates IDs.
2. **Click "Run December 2026 payroll"** (or type `Run payroll`). Tool traces show
   `payroll.validate` (4 credits) and `payroll_batch.computeBatch` (6 credits) with placeholder
   keys and host `tee:payroll_batch@0.1.0`. The reply mentions 8 of 8 validated, a Ravi Menon visa
   warning, aggregate totals and an approval card.
3. **Open the Payroll tab** and show the placeholder lines table: every gross/deduction/net/IBAN
   cell is a key resolved inside the enclave. Go back to **Delegation**, revoke
   `payroll.execute`, return to Agent and click **Approve & execute payroll**. The payout is
   blocked (`delegation.check` step, 0 credits, pending run untouched). Restore the scope.
4. **Approve again.** Trace shows `payroll_batch.executeBatch`, `bank.transfer`, `wps.submit`;
   the reply reports net paid and refs. A **"Send payslips"** button appears; click it — trace
   shows `payslips.dispatch`, emails never exposed.
5. **Payroll tab → Download WPS (sandbox).** A CSV downloads with the sandbox SIF header and
   `EDR` rows (this authorised founder export is the only place raw values appear; it adds a
   `wps.export` audit event).
6. **Agent:** `Add 10% bonus for all` — sealed bonus computed inside the enclave, only the basis
   and refs returned. `Reimburse Mohammed AED 1,250 for client visit` — explicit off-cycle
   payment. `Check compliance` — Ravi's visa flag, no blocking issues. `Show audit summary`.
7. **Team → Add employee.** Show the trust banner; submit a valid hire (or try a bad IBAN to see
   inline field errors). The new hire appears with a DID, placeholder keys and a sealed badge,
   and the agent still sees only metadata.
8. **Audit tab:** filter by Enclave/Founder/Bank, show placeholder keys, hosts, credits and the
   blocked event. **Delegation tab:** DIDs, scopes, allowlisted hosts, contracts, private map.
9. **Open `/dashboard`** (sidebar link): public traction board with unique DIDs, runs executed,
   credits (simulated), total net paid, audit events and the honest demo disclaimer.

## API reference

All handlers run on the Node runtime and return JSON unless noted. GET handlers await
`connection()` for `cacheComponents`. Route-level `runtime`/`dynamic` exports are omitted because
Next.js 16 with `cacheComponents: true` rejects them.

| Method | Route | Purpose |
| --- | --- | --- |
| GET | `/api/state` | Full workspace `AppState` (public employees, runs, off-cycle, audit, scopes, chat, sanitized context, stats) |
| GET | `/api/health` | `{status, app, mode, seal, employees, auditEvents}` |
| POST | `/api/agent/chat` | `{message}` (1–1000 chars) → `{state, message}` |
| POST | `/api/agent/approve` | `{runId?}` → `{ok, state, message}`; `ok:false` (200) when blocked by delegation or no pending run |
| POST | `/api/agent/payslips` | `{runId}` → `{ok, state, message}` |
| POST | `/api/employees` | Employee fields (AED figures, IBAN, Emirates ID, dates, email, bank) → `201 {employee, state}` or `400 {errors}` |
| POST | `/api/delegations/toggle` | `{id}` → `{state}` |
| GET | `/api/payroll/[id]/wps` | Paid runs only; `text/csv` attachment built inside the enclave (saves a `wps.export` audit event), 404 if missing/unpaid |
| GET | `/api/traction` | Public-safe aggregate traction payload for `/dashboard` |

Optional LLM env: `LLM_API_KEY`, `LLM_BASE_URL` (default `https://api.openai.com/v1`),
`LLM_MODEL` (default `gpt-4o-mini`). Only unmatched chat messages are sent, with sanitized
context and no raw private values.

## Data & privacy notes

- **Demo data is synthetic.** Names, emails (`@nakhla.example`), IBANs (`AE` + 21 digits), Emirates
  IDs (`784-…`), salaries and dates are fictional. Hosts (`*-sandbox.mizan.example`) and bank/WPS
  submissions are simulated; refs are random hex. No real money moves.
- **Sealing:** `seal()` uses AES-256-GCM with a random 12-byte IV and 16-byte tag per record;
  stored format `sealed:v1:<base64(iv|tag|ciphertext)>`. The vault key comes from
  `MIZAN_VAULT_KEY` (base64 32 bytes) or `data/vault.key` (mode 0600). Without the key the blobs
  cannot be opened.
- **Exposure boundary:** `EmployeePublic`, `PayrollLine`, `OffCyclePayment`, `AuditEvent` detail,
  `sanitizedContext`, `/api/traction` and chat replies carry no raw private fields. The WPS export
  is the only explicit declassification path and is logged.
- **LLM:** disabled unless `LLM_API_KEY` is present; even then it receives the sanitized context
  only. It was not exercised in this environment (no key).
- **Storage:** a single JSON file (`data/mizan.json`) is intended for the hackathon demo, not for
  production or multi-user deployment; there is no API authentication. If you put real employee
  data in it, protect the `data/` directory and the vault key accordingly.
- **Mock enclave caveat:** sealing at rest and placeholder-only context are real; hardware TEE
  attestation is **not** — that requires the live T3 path.

## Environment variables

| Variable | Default | Notes |
| --- | --- | --- |
| `MIZAN_VAULT_KEY` | generated `data/vault.key` | Base64 32-byte AES-256-GCM key |
| `T3_MODE` | `mock` | Set `live` (with a signer key) to route validate/aggregate through the T3 testnet contract |
| `T3N_ENV` | `testnet` | `testnet` (default), `sandbox` or `production` |
| `T3N_API_KEY` | — | Live T3 signer/API key (server-side only; never commit) |
| `T3N_SESSION_PRIVATE_KEY` | falls back to `T3N_API_KEY` | Optional explicit signer key |
| `T3N_ORG_DID` | — | Live organisation DID (falls back to the authenticated DID) |
| `T3N_TENANT_DID` | — | Live tenant DID (used in contract and map names) |
| `T3N_AGENT_DID` | — | Live agent DID |
| `T3N_BASE_URL` | node default | Optional T3n node base URL |
| `T3N_INITIAL_GRANT_BASE_UNITS` | `20000000000` | Used to derive consumed credits for the dashboard |
| `MIZAN_DATA_DIR` | `/tmp/mizan-data` on Vercel, else `./data` | Writable state directory; use a persistent volume for real data |
| `MIZAN_VAULT_WASM` / `MIZAN_PAYROLL_WASM` | — | Optional contract artifact handles (registration is done via the T3n SDK) |
| `LLM_API_KEY` | — | Enables optional LLM upgrade for unmatched chat |
| `LLM_BASE_URL` | `https://api.openai.com/v1` | OpenAI-compatible base URL |
| `LLM_MODEL` | `gpt-4o-mini` | Model name |

`.gitignore` ignores `/data` and `.env*`.

## Verification

Local mock-mode verification performed earlier on this machine (Node 24 / npm 11, Windows PowerShell, no Rust, no T3 key, no LLM key):

- **`npm run lint`** — clean (0 errors, 0 warnings).
- **`npm run build`** — passes; all API routes dynamic, `/` and `/dashboard` prerendered static
  client shells.
- **Smoke test** against `npm run start -- -p 3900`:
  - `/api/health` → `status:ok`, `mode:mock`, `seal:aes-256-gcm`, 8 seeded employees.
  - `/api/state` → 8 employees, 2 seeded paid runs, 1 seeded off-cycle reimbursement, 22 audit
    events, 105 simulated credits; `sanitizedContext`, public employee payload and audit payload
    contain **no** raw IBAN (`AE\d{21}`), Emirates ID (`784-…`), `@nakhla.example` email, salary
    figures or `sealed:v1:` blobs. Ravi Menon shows `visa: expiring`.
  - Chat `Run this month's payroll` → pending `PR-2026-12`, 8/8 validated, Ravi warning, 10
    credits across `payroll.validate` + `payroll_batch.computeBatch`.
  - Revoke `payroll.execute` → `Approve` returns `ok:false`, run stays pending, blocked
    `delegation.check` step; restore → `Approve` succeeds, run paid with WPS ref, 7 credits across
    execute/bank/WPS; `Send payslips` sets `payslipsSentAt` and all 8 `payslipSent` flags.
  - `Add 10% bonus for all` → sealed bonus, 8 recipients, placeholder keys, no per-employee
    amounts. `Reimburse Mohammed AED 1,250…` → explicit AED 1,250.00 payment with ref.
    `Check compliance` mentions Ravi's expiring visa and 0 blocking issues.
  - Team/onboarding/delegation/audit/help/fallback intents respond; empty chat returns 400.
  - `POST /api/employees` valid → 201, `EMP-009` with 6 placeholders and `employee.onboard`
    audit (8 credits); bad IBAN/EID/dates/email → 400 with per-field errors and no echo of raw
    values; duplicate IBAN → 400. Public employee list still contains no raw values.
  - `GET /api/payroll/PR-2026-12/wps` → 200 `text/csv` attachment with the sandbox SIF header and
    8 `EDR` rows (authorised export); `wps.export` audit logged (1 credit).
  - `GET /api/traction` → 11 unique DIDs, 3 paid/3 total runs, 3 off-cycle payments, 142 credits,
    37 audit events, 3 hosts, disclaimer present. `/` and `/dashboard` return 200.
  - After testing, the server process was stopped and `data/` removed so the next launch
    re-seeds a pristine demo.
- **Live T3 testnet verification (2026-12-19):** see the section below — authenticated live session,
  contract-backed validate/aggregate calls and metered T3N credits were verified against the
  production deployment.
- **Not verified locally:** Rust/WASM compilation in this workspace (no Rust toolchain) and the
  optional LLM path (no key). Live contract calls are verified in production; the exact binary
  provenance of the registered contract is not reproducible from this repo.

### Live T3 testnet verification (2026-12-19)

Against https://mizan-payroll-agent.vercel.app (production, `T3_MODE=live`, `T3N_ENV=testnet`):

- `GET /api/health` → `status:ok`, `mode:live`, `t3Env:testnet`, contract
  `z:e16800263855598ab91850faaa55f88111d64783:payroll_batch@0.1.0`, 8 employees, 22 audit events.
- `POST /api/agent/chat {"message":"Run this month's payroll"}` → pending `PR-2026-12`; the audit
  trail shows `payroll.validate` and `payroll_batch.computeBatch` executed in the **live T3 TEE**
  (host `z:e16800263855598ab91850faaa55f88111d64783:payroll_batch@0.1.0`), returning aggregate
  totals only (gross AED 144,400.00, net AED 143,900.00, 8/8 validated, 1 visa warning). The run
  payload contains placeholders only.
- T3N ledger moved from 1,790.623904 consumed (v11) to **1,850.791369 consumed (v13)** across the
  live run session (chat compute + approval execute) — +60.167465 testnet credits, the durable
  metered signal.
- `POST /api/agent/approve {"runId":"PR-2026-12"}` → paid with sandbox refs `TX-…` and WPS ref
  `WPS-889b6f` (no real money); audit adds `executeBatch`, `bank.transfer`, `wps.submit`.
- `GET /api/traction` after the run → `mode:live`, 11 DIDs, 3/3 paid runs, 27 audit events,
  in-app audit credits 122, net paid AED 431,700 (sandbox), T3N ledger v13.
- `GET /dashboard` → 200; shows the live T3N consumed/balance figures and the demo-org counters.
- **Cold-start reset observed:** after the honesty-fix redeploy (2026-12-19 09:40Z), in-app
  counters returned to seed values (2/2 paid, 22 audit events, 105 credits) while the T3N ledger
  stayed at **1,850.791369 consumed / 18,149.208631 remaining (v13)**. `/api/traction` now returns
  `demoData: true`, `dataSource: "synthetic-demo-org"` and the updated disclaimer. Snapshots:
  `submission/traction-snapshot-2026-12-19.json`, `submission/health-snapshot-2026-12-19.json`.
- **Ephemeral state:** on Vercel the JSON store lives in `/tmp`, so a cold start can re-seed and
  reset in-app counters. The T3N ledger is durable, the JSON counters are not. See
  `submission/evidence-log.md` for the captured timeline.

## Traction playbook (Terminal 3 Agent Challenge)

Scoring is 80% traction (credits consumed across unique DIDs + dashboard) and 20% visibility.
In live mode the same flows should drive metered credits:

**Current status (2026-12-19):** live testnet session, private KV writes and contract-backed
validate/aggregate with metered T3N credits are working (1,850.79 T3N consumed, ledger v13).
Still pending for traction: repeat payroll runs for real SME orgs (the workspace org is the
fictional demo), a persistent store, and visibility posts tagging `@terminal3io`.

| Action | Credits (mock / expected live) |
| --- | --- |
| Onboard sealed employee (`employee.onboard`) | 8 |
| Validate payroll batch | 4 |
| Compute payroll batch | 6 |
| Execute batch (contract + bank transfer + WPS submit) | 3 + 2 + 2 |
| Off-cycle payment (contract + bank transfer) | 3 + 2 |
| Dispatch payslips | 1 |
| WPS SIF export | 1 |
| Read-only directory/compliance/audit chat | 0 (no network call) |

Suggested 7-day plan:

1. **Day 1–2 — Live provisioning.** Claim a T3 account and credits; build and register
   `employee_vault` and `payroll_batch` from the real `agent-vault-starter` WIT; create the tenant
   private map and test sealing/round-trip; confirm metered credit debits in the T3 usage feed.
2. **Day 3 — Wire the live adapter.** Replace enclave functions behind an interface so the same
   routes call T3n `executeAndDecode`, address IDs, real allowlisted hosts and real delegations.
   Keep mock mode as the offline demo fallback.
3. **Day 4 — Expand credit surface honestly.** Add monthly payroll for more synthetic orgs/DIDs,
   payslip dispatch, WPS batches and off-cycle flows; expose a public read-only traction board
   that pulls live aggregate counters from the node/tenant.
4. **Day 5 — Visibility.** Record a 90-second demo video of the blocked-approval and WPS-export
   moments; publish a short write-up ("Payroll that runs without the AI ever seeing a salary")
   with the architecture diagram and placeholder-context screenshot; post in T3 community channels
   and LinkedIn.
5. **Day 6 — Feedback loop.** Share the dashboard with design partners (SME founders/accountants),
   collect which workflows consume the most credits, and add one high-value flow (e.g. visa expiry
   alerts or multi-tenant payroll).
6. **Day 7 — Submission.** Submit with dashboard link, repo, video, verified credit totals and an
   honest live-vs-mock split. Keep the disclaimer visible on the dashboard at all times.

## Risks & caveats

- **Live T3 path is testnet-only and demo-org.** Verified on 2026-12-19: authenticated session,
  contract-backed validate/aggregate and metered T3N credits. Mainnet/production was not attempted,
  and the workspace org is the fictional Nakhla Foods demo (synthetic employees/runs).
- **Contract provenance.** The live `payroll_batch@0.1.0` contract is registered on testnet and its
  calls are visible in the audit trail; this workspace has no Rust toolchain, so the exact WASM
  binary cannot be rebuilt here. `contracts/` holds the Rust/WIT source and build steps.
- **Bank/WPS payouts are sandboxed.** Founder approval and the audit trail are real app logic, but
  no real bank/WPS call or money movement happens; `bank.transfer`/`wps.submit` refs are sandbox.
- **Ephemeral Vercel state.** On Vercel the JSON store is `/tmp`; cold starts can re-seed and reset
  counters, and multiple instances do not share state. Set `MIZAN_DATA_DIR` to a persistent volume
  or move to a real DB before onboarding real users.
- **Two credit numbers.** In-app audit credits (105 seeded / 122 after one live run) are fixed
  weights per action; the durable figure is the T3N ledger (`/api/traction` → `t3Live`).
- **Mock enclave ≠ hardware TEE.** Sealing at rest, placeholder-only AI context, audit logging,
  approval gating and delegation revocation are implemented locally; attestation and real enclave
  isolation are not.
- **Simulated credits.** Credit counts are fixed per audit action locally; they are not network
  metered. The dashboard labels them as simulated in mock mode.
- **Single-process JSON DB.** `data/mizan.json` has no auth/roles, is not safe for multi-instance
  deployment, and should not hold real PII in production. The vault key and data directory must be
  protected, and `/tmp` state on Vercel is ephemeral (see above).
- **Optional LLM untested.** The OpenAI-compatible call path exists but no key was available; the
  deterministic router is the tested path.
- **Next.js 16 config.** `cacheComponents: true` rejects route-level `runtime`/`dynamic` exports;
  the app relies on the default Node runtime and `await connection()` in GET handlers.
