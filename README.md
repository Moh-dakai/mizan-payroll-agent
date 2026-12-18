# Mizan (ميزان) — Confidential SME payroll & HR agent on T3

> **Demo honesty:** the default offline mode is a **mock enclave simulation** with **synthetic
> demo data** and **simulated credits**. Live T3 mode is a **reference integration skeleton** that
> requires a T3 account, API key and credits, compiled Rust/WASM contracts and allowlisted
> bank/payroll partners — none of which were available in this build environment, so the live path
> has **not** been exercised. No real money moves.

## Live Deployment

- **Live App (Vercel):** https://mizan-payroll-agent.vercel.app
- **Public Traction Dashboard:** https://mizan-payroll-agent.vercel.app/dashboard
- **Public APIs:** https://mizan-payroll-agent.vercel.app/api/traction · https://mizan-payroll-agent.vercel.app/api/health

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

| Capability | Offline mock mode (default) | Live T3 mode |
| --- | --- | --- |
| Payroll validate/compute/approve | Yes — mock enclave logic in `src/lib/enclave.ts` | Reference skeleton only (`src/lib/t3-live.ts`) |
| Sealing | Real AES-256-GCM per-record sealing in `data/mizan.json` | Would store sealed records in the tenant private KV map |
| Credits | **Simulated** counts per action | Metered by T3n per call |
| DIDs | Mock `did:t3n:z` + SHA-256 prefix | Real DIDs from authenticated T3n session |
| Delegation | Real state machine (revoke blocks execution) in local DB | Scoped member delegations on T3n |
| Bank/WPS/notify | Fake refs, sandbox host names, no network calls | Allowlisted real/sandbox partner hosts |
| Contracts | Metadata + Rust/WIT reference in `contracts/` (not compiled) | Rust → wasm32-wasip2, registered/published via SDK |
| LLM | Deterministic router; optional OpenAI-compatible call not exercised | Same, plus live context |
| Traction dashboard | Works with simulated credits | Would show metered credits |

`getT3Mode()` only reports `live` when `T3_MODE=live` and both `T3N_API_KEY` and `T3N_ORG_DID` are
present; the live adapter is not wired into request flows. `ensureLiveSession()` in
`src/lib/t3-live.ts` is an unverified reference that throws a clear error listing missing env and
artifacts if called without them. See `contracts/README.md` for the real Rust/WIT workflow and the
skeleton's caveats.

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
| `T3_MODE` | `mock` | `live` only switches mode label when key + org DID are also present; live flows are not wired |
| `T3N_API_KEY` | — | Placeholder for live T3 account key (unused offline) |
| `T3N_ORG_DID` | — | Live organisation DID |
| `T3N_TENANT_DID` | — | Live tenant ID (needed by `ensureLiveSession` skeleton) |
| `T3N_AGENT_DID` | — | Live agent DID |
| `T3N_BASE_URL` | sandbox | Optional live node base URL |
| `T3N_SESSION_PRIVATE_KEY` | falls back to `T3N_API_KEY` | Live signer key for the reference skeleton |
| `MIZAN_VAULT_WASM` / `MIZAN_PAYROLL_WASM` | — | Compiled contract artifacts for live registration (not present) |
| `LLM_API_KEY` | — | Enables optional LLM upgrade for unmatched chat |
| `LLM_BASE_URL` | `https://api.openai.com/v1` | OpenAI-compatible base URL |
| `LLM_MODEL` | `gpt-4o-mini` | Model name |

`.gitignore` ignores `/data` and `.env*`.

## Verification

Performed on this machine (Node 24 / npm 11, Windows PowerShell, no Rust, no T3 key, no LLM key):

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
- **Not verified:** live T3 session and contract calls, Rust/WASM compilation
  (`contracts/payroll-batch`), optional LLM path (no keys).

## Traction playbook (Terminal 3 Agent Challenge)

Scoring is 80% traction (credits consumed across unique DIDs + dashboard) and 20% visibility.
In live mode the same flows should drive metered credits:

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

- **Live T3 path is unverified.** No API key, credits or network access to a T3n node were
  available; `ensureLiveSession()` is a documented skeleton and is not called by the app.
- **Rust contracts are not compiled.** `contracts/` is an illustrative skeleton; the WIT world and
  host function names must be replaced with vendored `agent-vault-starter` definitions. Some host
  call signatures in `lib.rs` are assumptions.
- **Mock enclave ≠ hardware TEE.** Sealing at rest, placeholder-only AI context, audit logging,
  approval gating and delegation revocation are implemented locally; attestation and real enclave
  isolation are not.
- **Simulated credits.** Credit counts are fixed per audit action locally; they are not network
  metered. The dashboard labels them as simulated in mock mode.
- **Single-process JSON DB.** `data/mizan.json` is not safe for multi-instance deployment, has no
  auth/roles, and should not hold real PII in production. The `data/` directory and vault key
  must be protected.
- **Optional LLM untested.** The OpenAI-compatible call path exists but no key was available; the
  deterministic router is the tested path.
- **Next.js 16 config.** `cacheComponents: true` rejects route-level `runtime`/`dynamic` exports;
  the app relies on the default Node runtime and `await connection()` in GET handlers.
