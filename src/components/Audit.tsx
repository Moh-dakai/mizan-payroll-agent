"use client";

import { useState } from "react";
import type { AppState } from "@/lib/types";
import { shortDateTime } from "@/lib/format";
import { Badge, Icon, PlaceholderChip, StatCard } from "./ui";

type Filter = "All" | "Enclave" | "Agent" | "Founder" | "Bank";

const FILTERS: Filter[] = ["All", "Enclave", "Agent", "Founder", "Bank"];

export function Audit({ state }: { state: AppState }) {
  const [filter, setFilter] = useState<Filter>("All");
  const events = [...state.audit].reverse().filter((event) => {
    if (filter === "All") return true;
    if (filter === "Bank") return event.actor === "Bank sandbox";
    return event.actor === filter;
  });

  const credits = state.audit.reduce((sum, event) => sum + event.credits, 0);
  const okCount = state.audit.filter((e) => e.outcome === "ok").length;
  const blockedCount = state.audit.filter((e) => e.outcome === "blocked").length;
  const warningCount = state.audit.filter((e) => e.outcome === "warning").length;

  return (
    <div className="space-y-4">
      <div>
        <p className="eyebrow">Audit</p>
        <h2 className="display text-2xl">Append-only trail, placeholders only</h2>
        <p className="mt-1 text-[0.75rem] text-muted">
          Every enclave, agent, founder and sandbox-bank action is recorded with placeholder keys
          and simulated credit counts.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        <StatCard label="Events" value={state.audit.length} />
        <StatCard
          label={state.mode === "live" ? "Metered credits" : "Simulated credits"}
          value={credits}
          tone="gold"
        />
        <StatCard label="OK / warning" value={`${okCount} / ${warningCount}`} tone="mint" />
        <StatCard
          label="Blocked"
          value={blockedCount}
          tone={blockedCount > 0 ? "rust" : "neutral"}
        />
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        {FILTERS.map((item) => (
          <button
            key={item}
            type="button"
            onClick={() => setFilter(item)}
            className={`chip transition ${
              filter === item
                ? "chip-mint !border-emerald/40 font-bold"
                : "hover:border-emerald/30"
            }`}
            aria-pressed={filter === item}
          >
            {item}
          </button>
        ))}
        <span className="ml-auto text-[0.65rem] text-muted">
          Showing {events.length} of {state.audit.length} · newest first
        </span>
      </div>

      <div className="card divide-y divide-line overflow-hidden">
        {events.length === 0 ? (
          <p className="px-4 py-8 text-center text-sm text-muted">No events for this filter.</p>
        ) : (
          events.map((event) => {
            const tone =
              event.outcome === "ok"
                ? "mint"
                : event.outcome === "warning"
                  ? "gold"
                  : "rust";
            const actorTone =
              event.actor === "Enclave"
                ? "mint"
                : event.actor === "Founder"
                  ? "ink"
                  : event.actor === "Bank sandbox"
                    ? "gold"
                    : event.actor === "Agent"
                      ? "neutral"
                      : "neutral";
            return (
              <article key={event.id} className="px-4 py-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="mono text-[0.62rem] text-muted">
                    {shortDateTime(event.ts)}
                  </span>
                  <Badge tone={actorTone}>{event.actor}</Badge>
                  <span className="mono text-[0.72rem] font-bold text-ink">
                    {event.action}
                  </span>
                  <span className="text-[0.68rem] text-muted">→ {event.target}</span>
                  <Badge tone={tone} className="ml-auto">
                    {event.outcome}
                  </Badge>
                  <span className="chip chip-gold !py-0 !text-[0.6rem]">
                    {event.credits} credits
                  </span>
                </div>
                <p className="mt-1.5 text-[0.75rem] leading-snug text-ink/80">{event.detail}</p>
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                  {event.host ? (
                    <span className="chip !px-1.5 !py-0 !text-[0.6rem]">
                      <Icon name="external" className="h-2.5 w-2.5" />
                      <span className="mono">{event.host}</span>
                    </span>
                  ) : null}
                  {event.ref ? (
                    <span className="mono text-[0.62rem] font-semibold text-emerald-deep">
                      {event.ref}
                    </span>
                  ) : null}
                  {event.placeholders.map((p) => (
                    <PlaceholderChip key={p} value={p} />
                  ))}
                </div>
              </article>
            );
          })
        )}
      </div>

      <p className="flex items-center gap-1.5 text-[0.68rem] text-muted">
        <Icon name="lock" className="h-3.5 w-3.5 text-emerald" />
        Values never appear in logs — only field names as placeholder keys.
      </p>
    </div>
  );
}
