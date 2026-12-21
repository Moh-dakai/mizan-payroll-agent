# Mizan (ميزان) — Terminal 3 Agent Challenge Submission Pack

**Challenge:** Terminal 3 Agent Challenge (Superteam Earn)  
**Scoring:** 80% real traction (credits consumed across unique DIDs + analytics proof) · 20% visibility (`@terminal3io` on X/Telegram)

## Ready-to-Submit Fields

| Field | Value |
|---|---|
| **Live App URL** | https://mizan-payroll-agent.vercel.app |
| **Public Traction Dashboard** | https://mizan-payroll-agent.vercel.app/dashboard |
| **Public Traction JSON API** | https://mizan-payroll-agent.vercel.app/api/traction |
| **Public GitHub Repo** | https://github.com/Moh-dakai/mizan-payroll-agent |
| **T3 Network** | `testnet` (`https://cn-api.sg.testnet.t3n.terminal3.io`) |
| **T3 Tenant DID** | `did:t3n:e16800263855598ab91850faaa55f88111d64783` |
| **T3 Organisation DID** | `did:t3n:96cb3ddf1125185e23248a29500a9a54441f89a0` |
| **T3 Agent DID** | `did:t3n:dfafb1fb708d6090013d13b93047244d4ddc1e85` |
| **Deployed TEE Contract (`wasm32-wasip2`)** | `z:e16800263855598ab91850faaa55f88111d64783:payroll_batch@0.1.0` (`contract_id: 1317`) |
| **Private KV Map** | `z:e16800263855598ab91850faaa55f88111d64783:employees` (readers/writers scoped `{ only: [1317] }`) |
| **Verified Metered Credit Usage (Ledger v15)** | `1,910.958834 T3N` consumed (`18,089.041166 T3N` remaining out of `20,000 T3N` grant) |
| **59s Demo Recording** | `submission/Mizan-Demo-Walkthrough.webm` |
| **X Post Draft** | `submission/x-post.md` |

## Remaining Manual Steps Before Submitting on Superteam Earn
1. **Generate additional real user traction (80% weight):** Share https://mizan-payroll-agent.vercel.app with 2–5 SMEs/accountants/testers to onboard employees (`POST /api/employees` stores sealed blobs in `z:...:employees`) and run payroll batches so more T3N credits burn naturally across unique DIDs/sessions.
2. **Post on X (20% weight):** Post the 59s video / screenshots using `submission/x-post.md` (tagging `@terminal3io` and linking https://mizan-payroll-agent.vercel.app/dashboard), then paste your X post URL below and in `README.md`.
3. **Submit on Superteam Earn:** Include the live dashboard URL, public repo, T3 DIDs + contract ID above, live T3N usage proof from `/api/traction`, and your X post link(s). *(Keep honesty clear: TEE contract & metered credits are live on T3 `testnet`; bank/WPS outbound payouts remain sandboxed with no real money moving.)*
