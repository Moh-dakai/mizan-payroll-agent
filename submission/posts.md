# X (Twitter) visibility posts - Mizan / Terminal 3 Agent Challenge

Goal: the 20% visibility part of the Terminal 3 Agent Challenge. Post from the founder account
with the project links and tag `@terminal3io`. Keep every claim honest: synthetic demo org,
testnet, sandbox payouts, durable T3N ledger vs ephemeral in-app counters.

## Post A - single post (recommended, under 280 chars)

> UAE payroll by an AI agent in a TEE. Mizan on @terminal3io testnet: sealed records in a private KV map, payroll validated+aggregated in payroll_batch@0.1.0, metered in T3N credits (1,850.79 T3N, 11 DIDs). Demo org, sandbox payouts. https://mizan-payroll-agent.vercel.app/dashboard

Notes:
- Replace nothing unless you want to add a "Built for [hackathon]" phrase.
- The link preview points at the public traction dashboard.
- If you attach a screenshot, use the dashboard showing T3N consumed/balance and the demo-org
  labels.

## Post B - short version

> Payroll agent for UAE SMEs, live on @terminal3io testnet. Sealed records in a private KV map, payroll validated+aggregated in payroll_batch@0.1.0, metered in T3N credits. Demo org, sandbox payouts. https://mizan-payroll-agent.vercel.app/dashboard

## Post C - thread version (use if you want more detail)

1/ I built Mizan: a multi-tenant payroll agent for UAE SMEs, live on @terminal3io testnet. Founder sets a mandate, the agent validates/computes payroll inside a TEE contract, founder approves, WPS export follows.

2/ Live on testnet: 11 DIDs (org, agent, tenant, 8 employees), sealed employee records in the tenant private KV map, validate/aggregate in `payroll_batch@0.1.0`, every call metered in T3N credits. 1,850.79 T3N consumed, ledger v13, 18,149.21 remaining.

3/ Evidence is public: https://mizan-payroll-agent.vercel.app/api/traction and https://mizan-payroll-agent.vercel.app/dashboard. Chat created PR-2026-12 (gross AED 144,400, net AED 143,900) and the audit trail shows the live contract invoke.

4/ What is NOT real yet, stated clearly: the org is a fictional demo SME, bank/WPS payouts are sandboxed (`TX-…`, `WPS-…` refs), Vercel JSON state is ephemeral (in-app counters reset on cold start; the T3N ledger is the durable signal), testnet only.

5/ Next: persistent store, real pilot SMEs, repeated live runs. Code: https://github.com/Moh-dakai/mizan-payroll-agent

## Optional ecosystem tags (only where they fit)

`@OOBEonSol` and `@SteveCapitalOS` belong to the Raqib / Steve Capital track. Do not tag them on
Mizan posts unless you are posting a combined "three agents" thread that explicitly mentions
Raqib.

## Posting checklist

- [ ] Open the dashboard and the GitHub repo while logged in so the link preview renders.
- [ ] Post Post A from the founder X account; pin or quote-repost if appropriate.
- [ ] Reply with the dashboard screenshot or the traction API link.
- [ ] Copy the post URL into the Terminal 3 challenge submission form / notes.
- [ ] Verify the post is public (not "Followers only") and the `@terminal3io` mention is a real
      mention (blue text in preview).
