"use client";

import Link from "next/link";
import { Icon, type IconName } from "./ui";
import type { AppState } from "@/lib/types";

export type Tab = "agent" | "payroll" | "team" | "audit" | "delegation";

export const TABS: Array<{ id: Tab; label: string; icon: IconName; hint: string }> = [
  { id: "agent", label: "Agent", icon: "agent", hint: "Confidential console" },
  { id: "payroll", label: "Payroll", icon: "payroll", hint: "Runs & off-cycle" },
  { id: "team", label: "Team", icon: "team", hint: "Sealed directory" },
  { id: "audit", label: "Audit", icon: "audit", hint: "Append-only trail" },
  { id: "delegation", label: "Delegation", icon: "delegation", hint: "Scopes & hosts" },
];

export function Sidebar({
  tab,
  onTab,
  state,
}: {
  tab: Tab;
  onTab: (tab: Tab) => void;
  state: AppState;
}) {
  const isMock = state.mode === "mock";
  return (
    <aside className="flex w-full shrink-0 flex-col border-b border-line bg-paper/70 px-4 py-4 lg:h-screen lg:w-64 lg:border-b-0 lg:border-r lg:px-5 lg:py-6">
      <div className="flex items-center justify-between lg:block">
        <div>
          <div className="flex items-baseline gap-2">
            <span className="font-arabic text-2xl leading-none text-emerald-deep" lang="ar" dir="rtl">
              ميزان
            </span>
            <span className="display text-xl">Mizan</span>
          </div>
          <p className="mt-1 text-[0.68rem] font-semibold uppercase tracking-[0.16em] text-muted">
            Confidential payroll on T3
          </p>
        </div>
        <Link
          href="/dashboard"
          className="btn-ghost !px-3 !py-2 text-[0.7rem] lg:hidden"
        >
          <Icon name="dashboard" className="h-4 w-4" />
          Dashboard
        </Link>
      </div>

      <nav
        className="mt-4 flex gap-1.5 overflow-x-auto pb-1 lg:mt-7 lg:flex-col lg:overflow-visible lg:pb-0"
        aria-label="Workspace sections"
      >
        {TABS.map((item) => {
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onTab(item.id)}
              aria-current={active ? "page" : undefined}
              className={`group flex shrink-0 items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-sm font-semibold transition lg:w-full ${
                active
                  ? "bg-emerald text-[#fffdf6] shadow-sm"
                  : "text-ink/80 hover:bg-emerald/8 hover:text-emerald-deep"
              }`}
            >
              <Icon
                name={item.icon}
                className={`h-[1.15rem] w-[1.15rem] ${active ? "text-[#fffdf6]" : "text-emerald"}`}
              />
              <span className="flex flex-col">
                <span>{item.label}</span>
                <span
                  className={`hidden text-[0.62rem] font-medium lg:block ${
                    active ? "text-[#fffdf6]/70" : "text-muted"
                  }`}
                >
                  {item.hint}
                </span>
              </span>
            </button>
          );
        })}
      </nav>

      <div className="mt-4 hidden lg:mt-auto lg:block">
        <div className="card-flat p-3.5">
          <div className="flex items-center justify-between">
            <span className="eyebrow">Trust mode</span>
            <span className={`chip ${isMock ? "chip-gold" : "chip-mint"}`}>
              {isMock ? "Mock" : "Live"}
            </span>
          </div>
          <p className="mt-2 flex items-start gap-1.5 text-[0.72rem] leading-snug text-muted">
            <Icon name="lock" className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald" />
            AI sees placeholders only. Sealed values resolve inside the enclave.
          </p>
          <p className="mt-2 text-[0.62rem] font-medium uppercase tracking-[0.12em] text-muted">
            {isMock ? "Simulated credits" : "T3 metered credits"}
          </p>
        </div>
        <Link
          href="/dashboard"
          className="mt-3 flex items-center justify-between rounded-xl border border-line bg-paper px-3 py-2.5 text-[0.75rem] font-semibold text-ink transition hover:border-emerald/40 hover:bg-emerald/5"
        >
          Public traction dashboard
          <Icon name="external" className="h-4 w-4 text-emerald" />
        </Link>
      </div>
    </aside>
  );
}
