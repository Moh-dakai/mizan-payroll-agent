"use client";

import { useState } from "react";
import type { AppState } from "@/lib/types";
import { aed, monthLabelFromOffset, shortDate } from "@/lib/format";
import type { Tab } from "./Sidebar";
import { Badge, Icon, PlaceholderChip, StatCard } from "./ui";

interface Props {
  state: AppState;
  onState: (state: AppState) => void;
  onRefresh: () => Promise<void>;
  onToast: (message: string) => void;
  onSendChat: (message: string) => Promise<void>;
  onNavigate: (tab: Tab) => void;
}

export function Payroll({ state, onState, onRefresh, onToast, onSendChat, onNavigate }: Props) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const runs = [...state.payrollRuns].reverse();
  const selected = runs.find((r) => r.id === selectedId) ?? runs[0];

  const runPayroll = async () => {
    setBusy(true);
    try {
      await onSendChat(`Run ${monthLabelFromOffset(0)} payroll`);
      onNavigate("agent");
    } catch {
      onToast("Could not start payroll");
    } finally {
      setBusy(false);
    }
  };

  const downloadWps = async () => {
    if (!selected) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/payroll/${selected.id}/wps`, { cache: "no-store" });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(data.error ?? "WPS export failed");
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `mizan-wps-${selected.id}-sandbox.csv`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
      await onRefresh();
      onToast("Sandbox WPS SIF downloaded from the enclave");
    } catch (error) {
      onToast(error instanceof Error ? error.message : "WPS export failed");
    } finally {
      setBusy(false);
    }
  };

  const approve = async () => {
    if (!selected) return;
    setBusy(true);
    try {
      const res = await fetch("/api/agent/approve", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ runId: selected.id }),
      });
      const data = (await res.json()) as { ok?: boolean; state?: AppState; error?: string };
      if (data.state) onState(data.state);
      onToast(data.ok ? "Payroll executed in the sandbox" : "Payout blocked — check delegation");
    } catch {
      onToast("Could not approve payroll");
    } finally {
      setBusy(false);
    }
  };

  const expiring = state.employees.filter((e) => e.visaStatus !== "ok");
  const offCycle = [...state.offCycle].reverse();

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="eyebrow">Payroll</p>
          <h2 className="display text-2xl">Runs, approvals and off-cycle payments</h2>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn-primary" onClick={runPayroll} disabled={busy}>
            <Icon name="payroll" className="h-4 w-4" />
            {busy ? "Working…" : `Run ${monthLabelFromOffset(0)} payroll`}
          </button>
          <button
            type="button"
            className="btn-ghost"
            onClick={downloadWps}
            disabled={busy || !selected || selected.status !== "paid"}
          >
            <Icon name="download" className="h-4 w-4" />
            Download WPS (sandbox)
          </button>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[280px_minmax(0,1fr)]">
        <div className="space-y-2">
          <p className="label px-1">Payroll runs · newest first</p>
          {runs.map((run) => {
            const active = selected?.id === run.id;
            return (
              <button
                key={run.id}
                type="button"
                onClick={() => setSelectedId(run.id)}
                className={`w-full rounded-2xl border p-3 text-left transition ${
                  active
                    ? "border-emerald bg-mint/60 shadow-sm"
                    : "border-line bg-paper hover:border-emerald/35"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold">{run.label}</span>
                  <Badge tone={run.status === "paid" ? "mint" : "gold"}>
                    {run.status === "paid" ? "paid" : "pending"}
                  </Badge>
                </div>
                <p className="mt-1 text-[0.68rem] text-muted">
                  {run.id} · pay {shortDate(run.payDate)}
                </p>
                <div className="mt-2 flex items-center justify-between text-[0.7rem]">
                  <span className="text-muted">{run.totals.headcount} employees</span>
                  <span className="font-bold">{aed(run.totals.netFils)}</span>
                </div>
                {run.wpsRef ? (
                  <p className="mono mt-1 text-[0.6rem] text-emerald-deep/70">{run.wpsRef}</p>
                ) : null}
              </button>
            );
          })}
        </div>

        {selected ? (
          <div className="space-y-4">
            <div className="card p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="display text-xl">{selected.label}</h3>
                    <Badge tone={selected.status === "paid" ? "mint" : "gold"}>
                      {selected.status === "paid" ? "paid" : "pending approval"}
                    </Badge>
                  </div>
                  <p className="mt-1 text-[0.72rem] text-muted">
                    {selected.id} · period {selected.periodStart} → {selected.periodEnd} · pay date{" "}
                    {selected.payDate}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {selected.status === "pending_approval" ? (
                    <button type="button" className="btn-primary" onClick={approve} disabled={busy}>
                      <Icon name="shield" className="h-4 w-4" />
                      Approve & execute
                    </button>
                  ) : null}
                  <Badge tone="neutral">{selected.contract}</Badge>
                </div>
              </div>

              {expiring.length > 0 && selected.status === "pending_approval" ? (
                <div className="mt-3 flex items-start gap-2 rounded-xl border border-gold/40 bg-gold-soft/50 px-3 py-2">
                  <Icon name="warning" className="mt-0.5 h-4 w-4 shrink-0 text-gold" />
                  <p className="text-[0.72rem] leading-snug text-ink/80">
                    Compliance warning:{" "}
                    {expiring
                      .map((e) => `${e.displayName} (${e.visaStatus})`)
                      .join(", ")}
                    . Expiring visas are non-blocking; an expired visa blocks the run.
                  </p>
                </div>
              ) : null}

              <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
                <StatCard label="Gross" value={aed(selected.totals.grossFils)} />
                <StatCard label="Deductions" value={aed(selected.totals.deductionsFils)} />
                <StatCard label="Net" value={aed(selected.totals.netFils)} tone="mint" />
                <StatCard label="Bank fee" value={aed(selected.totals.bankFeeFils)} />
                <StatCard
                  label="Employer cost"
                  value={aed(selected.totals.employerCostFils)}
                  hint="gross + bank fee"
                />
              </div>
              <p className="mt-2 text-[0.66rem] text-muted">
                Aggregate totals only — the minimum needed to approve. Per-employee figures never
                leave the enclave.
              </p>
            </div>

            <div className="card overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
                <div>
                  <p className="text-sm font-bold">Placeholder payroll lines</p>
                  <p className="text-[0.65rem] text-muted">
                    Each cell is a key resolved inside the enclave
                  </p>
                </div>
                <Badge tone="mint">
                  <Icon name="lock" className="h-3 w-3" />
                  sealed
                </Badge>
              </div>
              <div className="scroll-thin overflow-x-auto">
                <table className="w-full min-w-[760px] text-left text-[0.72rem]">
                  <thead className="bg-cream/60 text-[0.62rem] uppercase tracking-wider text-muted">
                    <tr>
                      <th className="px-3 py-2 font-bold">Employee</th>
                      <th className="px-3 py-2 font-bold">Gross</th>
                      <th className="px-3 py-2 font-bold">Deductions</th>
                      <th className="px-3 py-2 font-bold">Net</th>
                      <th className="px-3 py-2 font-bold">Destination</th>
                      <th className="px-3 py-2 font-bold">Status</th>
                      <th className="px-3 py-2 font-bold">Ref</th>
                    </tr>
                  </thead>
                  <tbody>
                    {selected.lines.map((line) => (
                      <tr key={line.code} className="border-t border-line/70">
                        <td className="px-3 py-2">
                          <p className="font-semibold">{line.displayName}</p>
                          <p className="text-[0.62rem] text-muted">
                            {line.code} · {line.role}
                          </p>
                        </td>
                        <td className="px-3 py-2">
                          <PlaceholderChip value={line.gross} />
                        </td>
                        <td className="px-3 py-2">
                          <PlaceholderChip value={line.deductions} />
                        </td>
                        <td className="px-3 py-2">
                          <PlaceholderChip value={line.net} />
                        </td>
                        <td className="px-3 py-2">
                          <PlaceholderChip value={line.iban} />
                        </td>
                        <td className="px-3 py-2">
                          <Badge tone={line.status === "paid" ? "mint" : "gold"}>
                            {line.status === "paid" ? "paid" : "pending"}
                          </Badge>
                        </td>
                        <td className="mono px-3 py-2 text-[0.62rem] text-muted">
                          {line.ref ?? "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="border-t border-line px-4 py-2.5 text-[0.66rem] text-muted">
                Lines never contain real values; placeholders resolve inside the enclave. WPS ref:{" "}
                <span className="mono">{selected.wpsRef ?? "not generated"}</span>
              </div>
            </div>
          </div>
        ) : (
          <div className="card flex min-h-[260px] items-center justify-center p-6 text-sm text-muted">
            No payroll runs yet. Run payroll to create the first batch.
          </div>
        )}
      </div>

      <div className="card p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="eyebrow">Off-cycle</p>
            <h3 className="display text-xl">Bonuses, reimbursements and advances</h3>
          </div>
          <Badge tone="neutral">{offCycle.length} payments</Badge>
        </div>
        {offCycle.length === 0 ? (
          <p className="mt-3 text-[0.75rem] text-muted">
            No off-cycle payments yet. Ask the agent for a bonus or reimbursement.
          </p>
        ) : (
          <div className="mt-3 grid gap-2 md:grid-cols-2 xl:grid-cols-3">
            {offCycle.map((payment) => (
              <div key={payment.id} className="card-flat p-3">
                <div className="flex items-center justify-between gap-2">
                  <Badge
                    tone={
                      payment.kind === "bonus"
                        ? "gold"
                        : payment.kind === "reimbursement"
                          ? "mint"
                          : "neutral"
                    }
                  >
                    {payment.kind}
                  </Badge>
                  <Badge tone={payment.amountMode === "sealed" ? "mint" : "neutral"}>
                    {payment.amountMode}
                  </Badge>
                </div>
                <p className="mt-2 text-sm font-bold">{payment.label}</p>
                <p className="text-[0.68rem] text-muted">
                  {payment.displayNames.length === state.employees.length
                    ? `${payment.displayNames.length} employees`
                    : payment.displayNames.join(", ")}
                </p>
                <p className="mt-2 text-sm font-bold text-emerald-deep">{payment.amountLabel}</p>
                <p className="mono mt-1 truncate text-[0.6rem] text-muted">
                  {payment.refs.join(", ")}
                </p>
                <p className="mt-1 text-[0.62rem] text-muted">{payment.reason}</p>
                <p className="mt-1 text-[0.6rem] uppercase tracking-wider text-muted">
                  {shortDate(payment.createdAt)}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
