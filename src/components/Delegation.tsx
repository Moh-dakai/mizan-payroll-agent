"use client";

import { useState } from "react";
import { PRIVATE_MAP } from "@/lib/config";
import type { AppState } from "@/lib/types";
import { shortDate } from "@/lib/format";
import { Badge, Icon } from "./ui";

interface Props {
  state: AppState;
  onState: (state: AppState) => void;
  onToast: (message: string) => void;
}

function DidCard({
  label,
  did,
  hint,
  onCopy,
}: {
  label: string;
  did: string;
  hint: string;
  onCopy: (value: string, label: string) => void;
}) {
  return (
    <div className="card-flat p-4">
      <p className="eyebrow">{label}</p>
      <p className="mono mt-2 break-all text-[0.72rem] font-semibold text-emerald-deep">{did}</p>
      <div className="mt-2 flex items-center justify-between gap-2">
        <p className="text-[0.64rem] leading-snug text-muted">{hint}</p>
        <button
          type="button"
          className="btn-ghost !px-2.5 !py-1.5 !text-[0.65rem]"
          onClick={() => onCopy(did, label)}
        >
          <Icon name="copy" className="h-3.5 w-3.5" />
          Copy
        </button>
      </div>
    </div>
  );
}

export function Delegation({ state, onState, onToast }: Props) {
  const [busyId, setBusyId] = useState<string | null>(null);

  const copy = async (value: string, label: string) => {
    try {
      await navigator.clipboard.writeText(value);
      onToast(`${label} copied`);
    } catch {
      onToast("Clipboard unavailable");
    }
  };

  const toggle = async (id: string, fn: string, status: string) => {
    setBusyId(id);
    try {
      const res = await fetch("/api/delegations/toggle", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      });
      const data = (await res.json()) as { state?: AppState; error?: string };
      if (!res.ok || !data.state) {
        onToast(data.error ?? "Could not update scope");
        return;
      }
      onState(data.state);
      onToast(
        status === "active"
          ? `${fn} revoked — payouts using it are blocked`
          : `${fn} restored — payouts can execute again`,
      );
    } catch {
      onToast("Could not update scope");
    } finally {
      setBusyId(null);
    }
  };

  const active = state.delegations.filter((d) => d.status === "active").length;

  return (
    <div className="space-y-4">
      <div>
        <p className="eyebrow">Delegation</p>
        <h2 className="display text-2xl">Scoped, revocable trust rails</h2>
        <p className="mt-1 text-[0.75rem] text-muted">
          Member delegation: founder DID → Mizan agent DID. Scoped per function, revocable at any
          time, and only toward allowlisted outbound hosts.
        </p>
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        <DidCard
          label="Organisation DID"
          did={state.orgDid}
          hint="Nakhla Foods Trading LLC · tenant owner"
          onCopy={copy}
        />
        <DidCard
          label="Mizan agent DID"
          did={state.agentDid}
          hint="Delegated agent · acts only through granted scopes"
          onCopy={copy}
        />
      </div>

      <div className="flex flex-wrap items-center gap-2 text-[0.7rem] text-muted">
        <Badge tone="mint">{active} active scopes</Badge>
        <Badge tone={state.delegations.length - active > 0 ? "rust" : "neutral"}>
          {state.delegations.length - active} revoked
        </Badge>
        <Badge>{state.employees.length} employee DIDs</Badge>
        <Badge>{state.hosts.length} allowlisted hosts</Badge>
      </div>

      <div className="card overflow-hidden">
        <div className="flex items-center justify-between border-b border-line px-4 py-3">
          <div>
            <p className="text-sm font-bold">Delegation scopes</p>
            <p className="text-[0.65rem] text-muted">
              Revoking <span className="mono">payroll.execute</span> blocks payouts and off-cycle
              payments before any transfer.
            </p>
          </div>
          <Icon name="key" className="h-4 w-4 text-emerald" />
        </div>
        <div className="divide-y divide-line">
          {state.delegations.map((scope) => {
            const revoked = scope.status === "revoked";
            return (
              <div key={scope.id} className="flex flex-wrap items-start gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="mono text-[0.74rem] font-bold">{scope.fn}</span>
                    <Badge tone={revoked ? "rust" : "mint"}>{scope.status}</Badge>
                    <span className="text-[0.62rem] text-muted">
                      granted {shortDate(scope.grantedAt)}
                    </span>
                  </div>
                  <p className="mt-1 text-[0.74rem] font-semibold">{scope.label}</p>
                  <p className="mt-0.5 text-[0.68rem] leading-snug text-muted">
                    {scope.description}
                  </p>
                </div>
                <button
                  type="button"
                  className={revoked ? "btn-primary" : "btn-ghost"}
                  onClick={() => toggle(scope.id, scope.fn, scope.status)}
                  disabled={busyId === scope.id}
                >
                  {busyId === scope.id ? "Updating…" : revoked ? "Restore" : "Revoke"}
                </button>
              </div>
            );
          })}
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="card p-4">
          <div className="flex items-center gap-2">
            <Icon name="external" className="h-4 w-4 text-emerald" />
            <p className="text-sm font-bold">Allowlisted outbound hosts</p>
          </div>
          <ul className="mt-3 space-y-2">
            {state.hosts.map((host) => (
              <li
                key={host.host}
                className="rounded-xl border border-line bg-cream/40 px-3 py-2"
              >
                <p className="mono text-[0.7rem] font-semibold text-emerald-deep">{host.host}</p>
                <p className="mt-0.5 text-[0.65rem] text-muted">{host.purpose}</p>
              </li>
            ))}
          </ul>
          <p className="mt-2.5 text-[0.64rem] leading-snug text-muted">
            The enclave refuses outbound calls to any destination not on this list. Placeholders
            are resolved only as part of an allowlisted call.
          </p>
        </div>

        <div className="card p-4">
          <div className="flex items-center gap-2">
            <Icon name="file" className="h-4 w-4 text-emerald" />
            <p className="text-sm font-bold">Registered TEE contracts</p>
          </div>
          <div className="mt-3 space-y-2">
            {state.contracts.map((contract) => (
              <div key={contract.name} className="rounded-xl border border-line bg-cream/40 px-3 py-2.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="mono text-[0.72rem] font-bold">
                    {contract.tail}@{contract.version}
                  </span>
                  <Badge tone="mint">tee</Badge>
                  <Badge tone={contract.status === "active" ? "mint" : "rust"}>
                    {contract.status}
                  </Badge>
                </div>
                <p className="mt-1 text-[0.68rem] leading-snug text-muted">{contract.summary}</p>
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {contract.functions.map((fn) => (
                    <span key={fn} className="chip !px-1.5 !py-0 !text-[0.6rem]">
                      <span className="mono">{fn}</span>
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="flex items-start gap-2 rounded-2xl border border-line bg-emerald-deep px-4 py-3 text-cream">
        <Icon name="lock" className="mt-0.5 h-4 w-4 shrink-0 text-gold-soft" />
        <p className="text-[0.72rem] leading-snug text-cream/85">
          <strong className="text-cream">Private map</strong>{" "}
          <span className="mono text-gold-soft">{PRIVATE_MAP}</span> holds each employee record as
          an AES-256-GCM sealed blob (two-layer encryption: sealed payload + enclave-private
          storage). Values are decrypted only inside the enclave to answer validation, aggregate and
          payout calls.
        </p>
      </div>
    </div>
  );
}
