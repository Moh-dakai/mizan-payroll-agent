"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { aed, shortDateTime } from "@/lib/format";
import { Icon } from "@/components/ui";

interface T3LiveSnapshot {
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

interface Traction {
  orgName: string;
  mode: "mock" | "live";
  t3Env?: string;
  demoData: boolean;
  dids: string[];
  orgs: number;
  employees: number;
  payrollRunsPaid: number;
  payrollRunsTotal: number;
  payments: number;
  auditEvents: number;
  creditsUsed: number;
  totalNetPaidFils: number;
  activeScopes: number;
  hosts: string[];
  contracts: number;
  lastActivityAt: string;
  t3Live?: T3LiveSnapshot | null;
  disclaimer: string;
}

function Stat({
  label,
  value,
  hint,
}: {
  label: string;
  value: string | number;
  hint?: string;
}) {
  return (
    <div className="rounded-2xl border border-line bg-paper/90 p-4">
      <p className="eyebrow">{label}</p>
      <p className="display mt-1.5 text-3xl text-ink">{value}</p>
      {hint ? <p className="mt-1 text-[0.68rem] leading-snug text-muted">{hint}</p> : null}
    </div>
  );
}

export default function DashboardPage() {
  const [data, setData] = useState<Traction | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const res = await fetch("/api/traction", { cache: "no-store" });
        const json = (await res.json()) as Traction & { error?: string };
        if (!res.ok) throw new Error(json.error ?? "Could not load traction");
        if (alive) {
          setData(json);
          setError(null);
        }
      } catch (err) {
        if (alive) setError(err instanceof Error ? err.message : "Could not load traction");
      }
    };
    void load();
    const timer = window.setInterval(() => {
      void load();
    }, 8000);
    return () => {
      alive = false;
      window.clearInterval(timer);
    };
  }, []);

  return (
    <div className="min-h-screen">
      <header className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-5 py-5">
        <div className="flex items-center gap-3">
          <span className="font-arabic text-3xl leading-none text-emerald-deep" lang="ar" dir="rtl">
            ميزان
          </span>
          <div>
            <p className="display text-xl leading-none">Mizan</p>
            <p className="text-[0.62rem] font-semibold uppercase tracking-[0.16em] text-muted">
              Confidential payroll on T3
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="chip chip-gold">
            {data?.mode === "live" ? `Public traction · Live T3 ${data.t3Env ?? "testnet"}` : "Public traction · demo numbers"}
          </span>
          <Link href="/" className="btn-ghost !py-2 !text-[0.72rem]">
            <Icon name="arrowRight" className="h-3.5 w-3.5" />
            Open workspace
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-5 pb-16">
        <section className="pt-6 lg:pt-10">
          <p className="eyebrow">Terminal 3 Agent Challenge · SME payroll</p>
          <h1 className="display mt-3 max-w-4xl text-4xl leading-[1.05] sm:text-5xl lg:text-6xl">
            Payroll that runs without the AI ever seeing a salary.
          </h1>
          <p className="mt-4 max-w-2xl text-[0.92rem] leading-relaxed text-ink/75">
            Mizan is a confidential SME payroll and HR agent for{" "}
            <strong>Nakhla Foods Trading LLC</strong>, Dubai. Salaries, IBANs, Emirates IDs, visa
            dates, contracts and emails stay sealed inside a mock TEE enclave. The agent validates,
            computes and executes payroll with placeholders — and the founder approves every batch.
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <span className="chip chip-mint">
              <Icon name="lock" className="h-3 w-3" />
              AES-256-GCM sealed records
            </span>
            <span className="chip">
              <Icon name="shield" className="h-3 w-3 text-emerald" />
              Human-in-the-loop approval
            </span>
            <span className="chip">
              <Icon name="key" className="h-3 w-3 text-emerald" />
              Scoped, revocable delegation
            </span>
            <span className="chip chip-gold">
              {data ? (data.mode === "live" ? "Live T3" : "Mock enclave") : "Loading"}
            </span>
          </div>
        </section>

        {error ? (
          <div className="mt-8 rounded-2xl border border-rust/30 bg-rust-soft px-4 py-3 text-sm text-rust">
            {error}
          </div>
        ) : null}

        <section className="mt-10">
          <div className="flex items-end justify-between gap-2">
            <div>
              <p className="eyebrow">Live traction</p>
              <h2 className="display text-2xl">Aggregate activity only</h2>
            </div>
            <p className="text-[0.65rem] text-muted">
              {data ? `Refreshes every 8s · last activity ${shortDateTime(data.lastActivityAt)}` : "Loading…"}
            </p>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">
            <Stat label="Unique DIDs" value={data ? data.dids.length : "—"} hint="Org + agent + employee DIDs" />
            <Stat label="Organisations" value={data ? data.orgs : "—"} />
            <Stat label="Employees onboarded" value={data ? data.employees : "—"} />
            <Stat
              label="Payroll runs executed"
              value={data ? data.payrollRunsPaid : "—"}
              hint={data ? `${data.payrollRunsTotal} total runs` : undefined}
            />
            <Stat label="Off-cycle payments" value={data ? data.payments : "—"} />
            <Stat
              label="Credits consumed"
              value={data?.t3Live ? `${data.t3Live.consumedFormatted} T3N` : data ? data.creditsUsed : "—"}
              hint={
                data?.t3Live
                  ? `${data.t3Live.balanceFormatted} T3N remaining · ledger v${data.t3Live.ledgerVersion}`
                  : "Simulated credits in mock mode"
              }
            />
            <Stat label="Audit events" value={data ? data.auditEvents : "—"} />
            <Stat
              label="Total net paid"
              value={data ? aed(data.totalNetPaidFils) : "—"}
              hint="Sandbox bank · no real money"
            />
            <Stat label="Active scopes" value={data ? data.activeScopes : "—"} />
            <Stat label="Allowlisted hosts" value={data ? data.hosts.length : "—"} />
            <Stat label="TEE contracts" value={data ? data.contracts : "—"} />
            <Stat
              label="Status"
              value={data ? "Operational" : "…"}
              hint={data?.mode === "live" ? `Live T3 ${data.t3Env ?? "testnet"} TEE` : "Mock enclave online"}
            />
          </div>
          {data ? (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {data.hosts.map((host) => (
                <span key={host} className="chip">
                  <span className="mono">{host}</span>
                </span>
              ))}
            </div>
          ) : null}
        </section>

        <section className="mt-12">
          <p className="eyebrow">How privacy works</p>
          <h2 className="display text-2xl">Three layers between the AI and a salary</h2>
          <div className="mt-4 grid gap-3 md:grid-cols-3">
            {[
              {
                icon: "lock" as const,
                step: "01",
                title: "Seal at the edge",
                body:
                  "Employee private fields are validated and sealed with AES-256-GCM per record. The API returns directory metadata only.",
              },
              {
                icon: "shield" as const,
                step: "02",
                title: "Compute inside the enclave",
                body:
                  "Validation, totals and payouts run inside the enclave. The agent sees aggregates, audit summaries and placeholder keys like {{EMP-001.iban}}.",
              },
              {
                icon: "key" as const,
                step: "03",
                title: "Founder approves, scopes can be revoked",
                body:
                  "Every payout needs founder approval. Revoking payroll.execute blocks execution before any transfer, and outbound calls only reach allowlisted hosts.",
              },
            ].map((item) => (
              <div key={item.step} className="card p-5">
                <div className="flex items-center justify-between">
                  <span className="flex h-9 w-9 items-center justify-center rounded-full bg-emerald/10 text-emerald">
                    <Icon name={item.icon} className="h-4 w-4" />
                  </span>
                  <span className="display text-2xl text-gold">{item.step}</span>
                </div>
                <h3 className="mt-3 text-sm font-bold">{item.title}</h3>
                <p className="mt-1.5 text-[0.75rem] leading-relaxed text-muted">{item.body}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="mt-12 grid gap-4 lg:grid-cols-[1.2fr_0.8fr]">
          <div className="card p-5">
            <p className="eyebrow">Trust primitives</p>
            <h2 className="display text-2xl">What makes the demo credible</h2>
            <ul className="mt-4 grid gap-2 sm:grid-cols-2">
              {[
                "Org DID + agent DID + employee DIDs",
                "Scoped, revocable member delegation",
                "Allowlisted outbound hosts",
                data?.t3Live ? `Private KV map ${data.t3Live.mapName}` : "Private KV map z:nakhla-foods-demo:employees",
                data?.t3Live ? `Live TEE contract ${data.t3Live.contractName}` : "AES-256-GCM sealed records at rest",
                "Placeholder-only AI context",
                "Append-only audit trail with credits",
                "Founder approval before every payout",
              ].map((item) => (
                <li key={item} className="flex items-start gap-2 text-[0.76rem] text-ink/80">
                  <Icon name="check" className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald" />
                  {item}
                </li>
              ))}
            </ul>
          </div>
          <div className="rounded-2xl bg-emerald-deep p-5 text-cream">
            <p className="eyebrow !text-gold-soft">{data?.mode === "live" ? "Live T3 status" : "Honest labelling"}</p>
            <h2 className="display mt-1 text-2xl">{data?.mode === "live" ? "Live T3 workspace" : "Demo workspace"}</h2>
            <p className="mt-3 text-[0.78rem] leading-relaxed text-cream/80">
              {data?.disclaimer ??
                "Demo workspace — synthetic data, sandbox hosts, simulated credits; live T3 mode not connected."}
            </p>
            <p className="mt-3 text-[0.72rem] leading-relaxed text-cream/65">
              {data?.t3Live
                ? `Connected to ${data.t3Live.contractName} on Terminal 3 ${data.t3Env ?? "testnet"} (tenant ${data.t3Live.tenantDid}). Contract calls and KV writes meter real T3N credits; bank/WPS transfers remain sandboxed.`
                : "Offline mode is a mock enclave simulation: sealed records live in local JSON and credits are simulated."}
            </p>
            <Link href="/" className="btn-gold mt-4">
              Explore the agent
              <Icon name="arrowRight" className="h-4 w-4" />
            </Link>
          </div>
        </section>

        <footer className="mt-12 border-t border-line pt-5 text-[0.65rem] text-muted">
          Mizan · Terminal 3 Agent Challenge demo · synthetic data · sandbox hosts · no real money
          moves. Aggregate figures only; no employee private data is exposed on this page.
        </footer>
      </main>
    </div>
  );
}
