"use client";

import { useCallback, useEffect, useState } from "react";
import type { AppState } from "@/lib/types";
import { AgentConsole } from "@/components/AgentConsole";
import { Audit } from "@/components/Audit";
import { Delegation } from "@/components/Delegation";
import { Payroll } from "@/components/Payroll";
import { Sidebar, TABS, type Tab } from "@/components/Sidebar";
import { Team } from "@/components/Team";
import { Icon } from "@/components/ui";

export default function Workspace() {
  const [state, setState] = useState<AppState | null>(null);
  const [tab, setTab] = useState<Tab>("agent");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    void (async () => {
      try {
        const res = await fetch("/api/state", { cache: "no-store" });
        const data = (await res.json()) as AppState & { error?: string };
        if (!res.ok) throw new Error(data.error ?? "Failed to load workspace");
        if (alive) setState(data);
      } catch (err) {
        if (alive) {
          setError(err instanceof Error ? err.message : "Failed to load workspace");
        }
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  const refresh = useCallback(async () => {
    const res = await fetch("/api/state", { cache: "no-store" });
    const data = (await res.json()) as AppState & { error?: string };
    if (!res.ok) throw new Error(data.error ?? "Refresh failed");
    setState(data);
  }, []);

  const sendChat = useCallback(async (text: string) => {
    const res = await fetch("/api/agent/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: text }),
    });
    const data = (await res.json()) as { state?: AppState; error?: string };
    if (!res.ok || !data.state) {
      throw new Error(data.error ?? "The agent could not respond");
    }
    setState(data.state);
  }, []);

  const showToast = useCallback((message: string) => {
    setToast(message);
    window.setTimeout(() => setToast(null), 3600);
  }, []);

  const activeTab = TABS.find((t) => t.id === tab) ?? TABS[0];

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center px-6">
        <div className="card w-full max-w-sm p-8 text-center">
          <p className="font-arabic text-5xl leading-none text-emerald-deep" lang="ar" dir="rtl">
            ميزان
          </p>
          <p className="display mt-4 text-2xl">Mizan</p>
          <p className="mt-1 text-[0.7rem] font-semibold uppercase tracking-[0.16em] text-muted">
            Confidential payroll on T3
          </p>
          <div className="mx-auto mt-6 flex w-fit items-center gap-1.5">
            <span className="h-2 w-2 animate-bounce rounded-full bg-emerald [animation-delay:-0.2s]" />
            <span className="h-2 w-2 animate-bounce rounded-full bg-gold [animation-delay:-0.1s]" />
            <span className="h-2 w-2 animate-bounce rounded-full bg-emerald" />
          </div>
          <p className="mt-4 text-xs text-muted">Unsealing the workspace…</p>
        </div>
      </div>
    );
  }

  if (error || !state) {
    return (
      <div className="flex min-h-screen items-center justify-center px-6">
        <div className="card w-full max-w-md p-8 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-rust-soft text-rust">
            <Icon name="warning" className="h-6 w-6" />
          </div>
          <h1 className="display mt-4 text-2xl">Backend unavailable</h1>
          <p className="mt-2 text-sm text-muted">{error ?? "Could not load workspace state."}</p>
          <button
            type="button"
            className="btn-primary mt-5"
            onClick={() => window.location.reload()}
          >
            <Icon name="refresh" className="h-4 w-4" />
            Retry
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col lg:flex-row">
      <Sidebar tab={tab} onTab={setTab} state={state} />

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-cream/70 px-4 py-3 backdrop-blur lg:px-7">
          <div className="min-w-0">
            <p className="eyebrow">{activeTab.hint}</p>
            <h1 className="display truncate text-xl">{activeTab.label}</h1>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="chip">
              <Icon name="bank" className="h-3 w-3 text-emerald" />
              {state.org.name}
            </span>
            <span className="chip chip-gold">Demo · synthetic</span>
            <span className="chip chip-mint">
              <Icon name="lock" className="h-3 w-3" />
              {state.mode === "mock" ? "Mock enclave" : "Live T3"}
            </span>
          </div>
        </header>

        <main className="min-w-0 flex-1 px-4 py-5 lg:px-7 lg:py-6">
          {tab === "agent" ? (
            <AgentConsole
              key="agent"
              state={state}
              onState={setState}
              onToast={showToast}
              onNavigate={setTab}
            />
          ) : null}
          {tab === "payroll" ? (
            <Payroll
              key="payroll"
              state={state}
              onState={setState}
              onRefresh={refresh}
              onToast={showToast}
              onSendChat={sendChat}
              onNavigate={setTab}
            />
          ) : null}
          {tab === "team" ? (
            <Team key="team" state={state} onState={setState} onToast={showToast} />
          ) : null}
          {tab === "audit" ? <Audit key="audit" state={state} /> : null}
          {tab === "delegation" ? (
            <Delegation key="delegation" state={state} onState={setState} onToast={showToast} />
          ) : null}
        </main>

        <footer className="border-t border-line px-4 py-3 text-[0.62rem] text-muted lg:px-7">
          Demo workspace · synthetic data · sandbox hosts · mock enclave · simulated credits. No
          real money moves and no live T3 network is connected.
        </footer>
      </div>

      {toast ? (
        <div
          role="status"
          aria-live="polite"
          className="fade-up fixed bottom-5 right-5 z-[60] max-w-xs rounded-2xl bg-ink px-4 py-3 text-[0.78rem] font-semibold text-cream shadow-xl"
        >
          <span className="flex items-start gap-2">
            <Icon name="check" className="mt-0.5 h-4 w-4 shrink-0 text-gold-soft" />
            {toast}
          </span>
        </div>
      ) : null}
    </div>
  );
}
