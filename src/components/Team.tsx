"use client";

import { useState } from "react";
import type { AppState, EmployeePublic } from "@/lib/types";
import { shortDate, shortDid } from "@/lib/format";
import { AddEmployeeModal } from "./AddEmployeeModal";
import { Avatar, Badge, Icon, PlaceholderChip } from "./ui";

interface Props {
  state: AppState;
  onState: (state: AppState) => void;
  onToast: (message: string) => void;
}

function VisaBadge({ employee }: { employee: EmployeePublic }) {
  if (employee.visaStatus === "expired") return <Badge tone="rust">Visa expired</Badge>;
  if (employee.visaStatus === "expiring") return <Badge tone="gold">Visa expiring ≤30d</Badge>;
  return <Badge tone="mint">Visa OK</Badge>;
}

export function Team({ state, onState, onToast }: Props) {
  const [open, setOpen] = useState(false);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow">Team</p>
          <h2 className="display text-2xl">Sealed employee directory</h2>
          <p className="mt-1 text-[0.75rem] text-muted">
            {state.employees.length} employees · every private field sealed at rest · public
            metadata only is shown to the agent.
          </p>
        </div>
        <button type="button" className="btn-primary" onClick={() => setOpen(true)}>
          <Icon name="plus" className="h-4 w-4" />
          Add employee
        </button>
      </div>

      <div className="flex items-start gap-2 rounded-2xl border border-line bg-paper px-4 py-3">
        <Icon name="shield" className="mt-0.5 h-4 w-4 shrink-0 text-emerald" />
        <p className="text-[0.72rem] leading-snug text-muted">
          Private fields are sealed with <strong className="text-ink">AES-256-GCM</strong> as
          per-record blobs; the API returns only directory metadata. The agent sees the code,
          display name, role, department, status, a visa boolean and placeholder keys.
        </p>
      </div>

      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {state.employees.map((employee) => (
          <article key={employee.id} className="card fade-up p-4">
            <div className="flex items-start gap-3">
              <Avatar name={employee.displayName} />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <h3 className="truncate text-sm font-bold">{employee.displayName}</h3>
                  <Badge tone="mint">
                    <Icon name="lock" className="h-2.5 w-2.5" />
                    sealed
                  </Badge>
                </div>
                <p className="mt-0.5 text-[0.72rem] text-muted">
                  {employee.role} · {employee.department}
                </p>
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-1.5">
              <Badge tone="neutral">{employee.code}</Badge>
              <Badge tone={employee.status === "active" ? "mint" : "gold"}>
                {employee.status}
              </Badge>
              <VisaBadge employee={employee} />
              <Badge tone="neutral">{employee.bankLabel}</Badge>
            </div>

            <div className="mt-3 rounded-xl border border-line bg-cream/40 px-2.5 py-2">
              <p className="label !text-[0.56rem]">Agent sees only placeholders</p>
              <div className="mt-1.5 flex flex-wrap gap-1">
                {employee.placeholders.map((p) => (
                  <PlaceholderChip key={p} value={p} />
                ))}
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-1 text-[0.62rem] text-muted">
              <span className="mono truncate" title={employee.did}>
                DID {shortDid(employee.did)}
              </span>
              <span>Started {shortDate(employee.startDate)}</span>
            </div>
          </article>
        ))}
      </div>

      {open ? (
        <AddEmployeeModal
          onClose={() => setOpen(false)}
          onCreated={(next) => onState(next)}
          onToast={onToast}
        />
      ) : null}
    </div>
  );
}
