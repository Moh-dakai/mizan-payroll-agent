# Mizan - Terminal 3 Agent Challenge submission

- **Live app:** https://mizan-payroll-agent.vercel.app
- **Traction dashboard:** https://mizan-payroll-agent.vercel.app/dashboard
- **APIs:** https://mizan-payroll-agent.vercel.app/api/traction · https://mizan-payroll-agent.vercel.app/api/health
- **Repository:** https://github.com/Moh-dakai/mizan-payroll-agent
- **Network:** Terminal 3 **testnet** (`T3N_ENV=testnet`)
- **Workspace org:** Nakhla Foods Trading LLC - a **fictional demo org** with 8 synthetic employees

## What is submitted

Mizan is a multi-tenant payroll agent for UAE SMEs. An SME founder delegates payroll to an AI
agent that carries an explicit authority mandate, prepares payroll batches, and executes only
after approval.

- **Sealed onboarding:** employee records are validated, sealed with AES-256-GCM, and written to
  the tenant private KV map on T3 testnet (`z:e16800263855598ab91850faaa55f88111d64783:employees`).
- **Contract-backed payroll:** batch validation and aggregation run in the registered TEE contract
  `z:e16800263855598ab91850faaa55f88111d64783:payroll_batch@0.1.0`; the agent receives only
  aggregate totals and placeholder-filled outputs, never raw IBAN/salary data.
- **Metered live credits:** every live call consumes real T3N testnet credits and appears on the
  dashboard (consumed, remaining, ledger version).
- **Founder approval + delegation:** local enforcement state machine (approval required above
  thresholds; revoking `payroll.execute` blocks approval), audit trail, WPS SIF CSV export,
  off-cycle payments, payslip dispatch.
- **Honest limitations:** payouts are sandboxed (`TX-…`, `WPS-…` refs, `bank-sandbox.mizan.example`,
  `wps-sandbox.mizan.example`, `notify-sandbox.mizan.example`); no real money moves.

## Live evidence captured 2026-12-19

| Signal | Value | Source |
| --- | --- | --- |
| Mode / environment | `live` / `testnet` | both snapshots |
| Registered contract | `z:e16800263855598ab91850faaa55f88111d64783:payroll_batch@0.1.0` | health snapshot |
| Private map | `z:e16800263855598ab91850faaa55f88111d64783:employees` | health snapshot |
| Unique DIDs | 11 (org, agent, tenant, 8 employees) | traction snapshot |
| T3N credits consumed | 1,850.791369 (baseline 1,790.623904 before the live run, +60.167465) | traction snapshot + live run log |
| T3N balance | 18,149.208631 testnet credits | traction snapshot |
| Ledger version | 13 (was 11 before the live run) | traction snapshot |
| Credits exhausted | `false` | traction snapshot |
| In-app audit events | 22 after cold-start reset (27 immediately after the live run) | traction snapshot + live run log |
| In-app payroll runs paid | 2/2 after cold-start reset (3/3 immediately after the live run) | traction snapshot + live run log |
| In-app audit credits | 105 after cold-start reset (122 immediately after the live run) | traction snapshot + live run log |
| Data honesty flags | `demoData: true`, `dataSource: "synthetic-demo-org"` | traction snapshot |

The durable traction metric is the **T3N ledger** (`t3Live`): it survived the Vercel cold start
unchanged, while the in-app JSON counters reset to seed values.

## Honest scope and limitations

- **Demo org, synthetic data.** Nakhla Foods Trading LLC and its 8 employees are fictional; the
  dashboard, README and `/api/traction` disclaimer say so.
- **Sandboxed payouts.** Approval, audit and contract execution are real app/TEE logic; the bank
  transfer, WPS submission and payslip notification are sandbox calls with fake references.
- **Testnet only.** No mainnet/production T3 usage, no real funds.
- **Ephemeral Vercel state.** The JSON store lives in `/tmp` and is not shared across instances or
  cold starts. A cold start was observed resetting in-app counters; only the T3N ledger persisted.
  Use `MIZAN_DATA_DIR` with a persistent volume (or a real database) before onboarding real users.
- **Two credit numbers.** In-app credits are fixed audit weights for demo UX; the T3N ledger is
  the network-metered figure. They are never added together.
- **Contract provenance.** `contracts/payroll-batch` holds the Rust/WIT source and build steps, but
  this workspace had no Rust toolchain; the exact WASM binary deployed for the live demo cannot be
  rebuilt from this repo alone.
- **No auth and no automated test suite.** The dashboard is public demo data; verification is
  `npm run lint`, `npm run build`, manual mock smoke tests and the live smoke test in
  [`evidence-log.md`](evidence-log.md).
- **LLM disabled.** Chat uses the deterministic router (no LLM key configured).

## Files in this submission pack

- [`evidence-log.md`](evidence-log.md) - timeline, exact observed outputs, reproduce commands and
  limitations.
- [`traction-snapshot-2026-12-19.json`](traction-snapshot-2026-12-19.json) - live `/api/traction`
  payload after the honesty fix and redeploy.
- [`health-snapshot-2026-12-19.json`](health-snapshot-2026-12-19.json) - live `/api/health` payload.
- [`posts.md`](posts.md) - X visibility post drafts tagging `@terminal3io` (and ecosystem tags).

## Remaining checklist (manual, not done here)

- [ ] Review the live app and dashboard once more.
- [ ] Post the visibility post from your X account ([`posts.md`](posts.md)); replace any optional
      bracketed text and verify the preview.
- [ ] Rotate any testnet key that was ever pasted into chat or logs; keep keys only in Vercel env.
- [ ] Submit the Terminal 3 challenge form with repo URL, live URLs and the X post link.
- [ ] For genuine traction beyond the demo: move state to a persistent store (`MIZAN_DATA_DIR`),
      onboard a real pilot SME (not the fictional org), and repeat live payroll runs so T3N credits
      accrue under that real org's DIDs.
