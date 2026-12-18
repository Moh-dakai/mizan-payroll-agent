"use client";

import { useEffect, useRef, useState } from "react";
import type { AgentStep, AppState, ChatMessage } from "@/lib/types";
import { aed, monthLabelFromOffset } from "@/lib/format";
import type { Tab } from "./Sidebar";
import { Avatar, Badge, Icon, PlaceholderChip, RichText, StatusDot } from "./ui";

interface Props {
  state: AppState;
  onState: (state: AppState) => void;
  onToast: (message: string) => void;
  onNavigate: (tab: Tab) => void;
}

function StepTrace({ step }: { step: AgentStep }) {
  const tone =
    step.status === "ok" ? "text-emerald" : step.status === "warning" ? "text-gold" : "text-rust";
  return (
    <div className="rounded-xl border border-line bg-paper/80 px-3 py-2">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <StatusDot status={step.status} />
        <span className="mono text-[0.7rem] font-semibold text-ink">{step.tool}</span>
        <span className="text-[0.62rem] font-medium text-muted">{step.ms} ms</span>
        <span className={`ml-auto text-[0.62rem] font-bold uppercase tracking-wider ${tone}`}>
          {step.status}
        </span>
        {step.credits > 0 ? (
          <span className="chip chip-gold !px-1.5 !py-0 !text-[0.6rem]">
            {step.credits} credits
          </span>
        ) : (
          <span className="chip !px-1.5 !py-0 !text-[0.6rem]">no credits</span>
        )}
      </div>
      <p className="mt-1 text-[0.72rem] leading-snug text-muted">{step.summary}</p>
      {step.host ? (
        <p className="mono mt-1 text-[0.62rem] text-emerald-deep/80">host: {step.host}</p>
      ) : null}
      {step.placeholders && step.placeholders.length > 0 ? (
        <div className="mt-1.5 flex flex-wrap gap-1">
          {step.placeholders.slice(0, 4).map((p) => (
            <PlaceholderChip key={p} value={p} />
          ))}
          {step.placeholders.length > 4 ? (
            <span className="text-[0.62rem] text-muted">+{step.placeholders.length - 4}</span>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function ApprovalCard({
  state,
  message,
  onState,
  onToast,
  onNavigate,
}: {
  state: AppState;
  message: ChatMessage;
  onState: (state: AppState) => void;
  onToast: (message: string) => void;
  onNavigate: (tab: Tab) => void;
}) {
  const [busy, setBusy] = useState(false);
  const run = state.payrollRuns.find((r) => r.id === message.pendingRunId);

  const approve = async () => {
    setBusy(true);
    try {
      const res = await fetch("/api/agent/approve", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ runId: message.pendingRunId ?? undefined }),
      });
      const data = (await res.json()) as { ok?: boolean; state?: AppState; error?: string };
      if (data.state) onState(data.state);
      if (data.ok) onToast("Payroll executed in the sandbox");
      else onToast("Payout blocked — see the agent reply");
    } catch {
      onToast("Could not approve payroll");
    } finally {
      setBusy(false);
    }
  };

  if (!run) {
    return (
      <div className="mt-3 rounded-xl border border-line bg-cream/60 px-3 py-2 text-[0.72rem] text-muted">
        This payroll run is no longer pending.
      </div>
    );
  }

  return (
    <div className="mt-3 rounded-2xl border border-gold/40 bg-gold-soft/50 p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Icon name="clock" className="h-4 w-4 text-gold" />
          <span className="text-[0.78rem] font-bold text-ink">Awaiting founder approval</span>
        </div>
        <Badge tone="gold">{run.id}</Badge>
      </div>
      <div className="mt-2 grid grid-cols-3 gap-2">
        <div>
          <p className="label !text-[0.58rem]">Headcount</p>
          <p className="text-sm font-bold">{run.totals.headcount}</p>
        </div>
        <div>
          <p className="label !text-[0.58rem]">Net</p>
          <p className="text-sm font-bold">{aed(run.totals.netFils)}</p>
        </div>
        <div>
          <p className="label !text-[0.58rem]">Bank fee</p>
          <p className="text-sm font-bold">{aed(run.totals.bankFeeFils)}</p>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" className="btn-primary" onClick={approve} disabled={busy}>
          <Icon name="shield" className="h-4 w-4" />
          {busy ? "Executing…" : "Approve & execute payroll"}
        </button>
        <button type="button" className="btn-ghost" onClick={() => onNavigate("payroll")}>
          Review in Payroll
          <Icon name="arrowRight" className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}

function PayslipCard({
  state,
  message,
  onState,
  onToast,
}: {
  state: AppState;
  message: ChatMessage;
  onState: (state: AppState) => void;
  onToast: (message: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  const run = state.payrollRuns.find((r) => r.id === message.payslipRunId);
  if (!run) return null;

  const send = async () => {
    setBusy(true);
    try {
      const res = await fetch("/api/agent/payslips", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ runId: run.id }),
      });
      const data = (await res.json()) as { ok?: boolean; state?: AppState; error?: string };
      if (data.state) onState(data.state);
      onToast(data.ok ? "Sealed payslips dispatched (simulated)" : "Payslips not sent");
    } catch {
      onToast("Could not send payslips");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mt-3 rounded-2xl border border-line bg-mint/40 p-3.5">
      <div className="flex items-center gap-2">
        <Icon name="send" className="h-4 w-4 text-emerald" />
        <span className="text-[0.78rem] font-bold">Payslips ready for {run.label}</span>
        {run.payslipsSentAt ? <Badge tone="mint">already sent</Badge> : null}
      </div>
      <button
        type="button"
        className="btn-gold mt-2.5"
        onClick={send}
        disabled={busy || Boolean(run.payslipsSentAt)}
      >
        <Icon name="file" className="h-4 w-4" />
        {busy ? "Dispatching…" : run.payslipsSentAt ? "Payslips dispatched" : "Send payslips"}
      </button>
    </div>
  );
}

export function AgentConsole({ state, onState, onToast, onNavigate }: Props) {
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [state.chat.length, busy]);

  const send = async (raw?: string) => {
    const text = (raw ?? input).trim();
    if (!text || busy) return;
    setInput("");
    setBusy(true);
    try {
      const res = await fetch("/api/agent/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: text }),
      });
      const data = (await res.json()) as { state?: AppState; error?: string };
      if (!res.ok || !data.state) {
        onToast(data.error ?? "The agent could not respond");
        return;
      }
      onState(data.state);
    } catch {
      onToast("The agent could not respond");
    } finally {
      setBusy(false);
    }
  };

  const suggestions = [
    `Run ${monthLabelFromOffset(0)} payroll`,
    "Add 10% bonus for all",
    "Reimburse Mohammed AED 1,250",
    "Check compliance",
    "Send payslips",
    "Show audit summary",
  ];

  const activeScopes = state.delegations.filter((d) => d.status === "active").length;
  const revokedScopes = state.delegations.length - activeScopes;
  const samplePlaceholders = state.employees[0]?.placeholders ?? [];

  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
      <section className="card flex min-h-[560px] flex-col overflow-hidden">
        <div className="flex items-center gap-3 border-b border-line px-4 py-3">
          <span className="relative flex h-10 w-10 items-center justify-center rounded-full bg-emerald text-[#fffdf6]">
            <Icon name="agent" className="h-5 w-5" />
            <span className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-paper bg-gold" />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-bold">Mizan agent</p>
            <p className="mono truncate text-[0.65rem] text-muted">{state.agentDid}</p>
          </div>
          <div className="ml-auto hidden items-center gap-2 sm:flex">
            <Badge tone={state.mode === "mock" ? "gold" : "mint"}>
              {state.mode === "mock" ? "Mock enclave" : "Live T3"}
            </Badge>
            <Badge>Placeholders only</Badge>
          </div>
        </div>

        <div className="scroll-thin flex-1 space-y-4 overflow-y-auto px-4 py-4">
          {state.chat.map((message) => {
            const isUser = message.role === "user";
            if (isUser) {
              return (
                <div key={message.id} className="flex justify-end">
                  <div className="max-w-[85%] rounded-2xl rounded-br-md bg-emerald px-3.5 py-2.5 text-[0.85rem] leading-relaxed text-[#fffdf6]">
                    {message.text}
                  </div>
                </div>
              );
            }
            return (
              <div key={message.id} className="fade-up flex gap-2.5">
                <Avatar name="Mizan Agent" size="sm" />
                <div className="min-w-0 max-w-[92%]">
                  {message.steps && message.steps.length > 0 ? (
                    <div className="mb-2 space-y-1.5">
                      {message.steps.map((step, index) => (
                        <StepTrace key={`${message.id}-${index}`} step={step} />
                      ))}
                    </div>
                  ) : null}
                  <div className="rounded-2xl rounded-tl-md border border-line bg-paper px-3.5 py-2.5">
                    <RichText text={message.text} />
                    {message.pendingRunId ? (
                      <ApprovalCard
                        state={state}
                        message={message}
                        onState={onState}
                        onToast={onToast}
                        onNavigate={onNavigate}
                      />
                    ) : null}
                    {message.payslipRunId ? (
                      <PayslipCard
                        state={state}
                        message={message}
                        onState={onState}
                        onToast={onToast}
                      />
                    ) : null}
                  </div>
                </div>
              </div>
            );
          })}
          {busy ? (
            <div className="flex items-center gap-2.5 pl-1 text-[0.75rem] font-medium text-muted">
              <span className="flex gap-1">
                <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-emerald [animation-delay:-0.2s]" />
                <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-emerald [animation-delay:-0.1s]" />
                <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-emerald" />
              </span>
              Mizan is checking the enclave…
            </div>
          ) : null}
          <div ref={endRef} />
        </div>

        <div className="border-t border-line px-4 py-3">
          <div className="mb-2 flex flex-wrap gap-1.5">
            {suggestions.map((s) => (
              <button
                key={s}
                type="button"
                className="chip transition hover:border-emerald/40 hover:bg-mint"
                onClick={() => void send(s)}
                disabled={busy}
              >
                {s}
              </button>
            ))}
          </div>
          <div className="flex items-end gap-2">
            <label htmlFor="agent-input" className="sr-only">
              Message Mizan
            </label>
            <textarea
              id="agent-input"
              className="input min-h-[46px] resize-none py-2.5"
              rows={1}
              placeholder="Ask Mizan to run payroll, add a bonus, check compliance…"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  void send();
                }
              }}
              disabled={busy}
            />
            <button
              type="button"
              className="btn-primary !h-[46px] !w-[46px] shrink-0 !px-0"
              onClick={() => void send()}
              disabled={busy || input.trim().length === 0}
              aria-label="Send message"
            >
              <Icon name="send" className="h-4 w-4" />
            </button>
          </div>
          <p className="mt-1.5 text-[0.62rem] text-muted">
            Enter to send · Shift+Enter for a new line · never paste real employee data into chat
          </p>
        </div>
      </section>

      <aside className="space-y-4">
        <div className="card overflow-hidden">
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <div>
              <p className="text-sm font-bold">What the AI can see</p>
              <p className="text-[0.65rem] text-muted">Live sanitized context sent to the router / LLM</p>
            </div>
            <Icon name="eye" className="h-4 w-4 text-emerald" />
          </div>
          <pre className="scroll-thin max-h-64 overflow-auto bg-[#fbf7ec] px-4 py-3 text-[0.62rem] leading-relaxed text-ink/80">
            {JSON.stringify(state.sanitizedContext, null, 2)}
          </pre>
        </div>

        <div className="rounded-2xl bg-emerald-deep p-4 text-cream">
          <div className="flex items-center gap-2">
            <Icon name="lock" className="h-4 w-4 text-gold-soft" />
            <p className="text-[0.78rem] font-bold">Sealed values never enter this context</p>
          </div>
          <p className="mt-1.5 text-[0.7rem] leading-snug text-cream/75">
            Salaries, IBANs, Emirates IDs, visa dates, contracts and emails stay sealed inside the
            mock TEE enclave. The agent works with keys like these:
          </p>
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {samplePlaceholders.map((p) => (
              <span
                key={p}
                className="rounded-md border border-white/15 bg-white/10 px-1.5 py-0.5 font-mono text-[0.62rem] text-gold-soft"
              >
                {p}
              </span>
            ))}
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2 border-t border-white/15 pt-2.5 text-[0.65rem]">
            <div>
              <p className="text-cream/60">Active scopes</p>
              <p className="font-bold text-cream">{activeScopes}</p>
            </div>
            <div>
              <p className="text-cream/60">Revoked</p>
              <p className="font-bold text-cream">{revokedScopes}</p>
            </div>
          </div>
        </div>

        <div className="card p-4">
          <p className="eyebrow">Allowlisted outbound hosts</p>
          <ul className="mt-2 space-y-1.5">
            {state.hosts.map((host) => (
              <li key={host.host} className="flex items-start gap-2">
                <Icon name="bank" className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald" />
                <div>
                  <p className="mono text-[0.68rem] font-semibold">{host.host}</p>
                  <p className="text-[0.62rem] leading-snug text-muted">{host.purpose}</p>
                </div>
              </li>
            ))}
          </ul>
          <p className="mt-2.5 text-[0.62rem] leading-snug text-muted">
            Outbound calls are restricted to these sandbox hosts. No other destination is reachable
            from the enclave.
          </p>
        </div>
      </aside>
    </div>
  );
}
