import type { Db, SanitizedContext } from "./types";
import { publicEmployee } from "./enclave";

export type { SanitizedContext, SanitizedEmployee } from "./types";

export async function buildSanitizedContext(
  db: Db,
  llmEnabled: boolean,
  mode: "mock" | "live" = "mock",
): Promise<SanitizedContext> {
  const employees = await Promise.all(db.employees.map(publicEmployee));
  const pending = [...db.payrollRuns]
    .reverse()
    .find((r) => r.status === "pending_approval");

  const ctx: SanitizedContext = {
    assistant: {
      app: "Mizan — confidential SME payroll & HR agent",
      orgDid: db.orgDid,
      agentDid: db.agentDid,
      mode,
    },
    org: {
      name: db.org.name,
      sector: db.org.sector,
      city: db.org.city,
      wpsBank: db.org.wpsBank,
      headcount: db.org.headcount,
    },
    policy: {
      canSee: [
        "employee code, display name, role, department, status",
        "visa status flag (ok / expiring / expired) only",
        "aggregate payroll totals (gross, deductions, net, bank fee)",
        "placeholder keys such as {{EMP-001.iban}}",
        "audit summaries and refs (never values)",
      ],
      cannotSee: [
        "salaries and allowances",
        "IBANs",
        "Emirates IDs",
        "visa expiry dates",
        "contract end dates and values",
        "emails",
        "sealed record ciphertext",
      ],
      guarantee:
        "Sensitive fields are sealed with AES-256-GCM and resolved only inside the enclave; the LLM receives this sanitized context and may reference placeholders, never values.",
    },
    employees: employees.map((e) => ({
      code: e.code,
      displayName: e.displayName,
      role: e.role,
      department: e.department,
      status: e.status,
      visaStatus: e.visaStatus,
      values: e.placeholders,
    })),
    payroll: {
      latestRuns: db.payrollRuns.slice(-3).map((r) => ({
        id: r.id,
        label: r.label,
        status: r.status,
        headcount: r.totals.headcount,
        grossFils: r.totals.grossFils,
        deductionsFils: r.totals.deductionsFils,
        netFils: r.totals.netFils,
        wpsRef: r.wpsRef,
        payslipsSentAt: r.payslipsSentAt,
      })),
      pendingRunId: pending?.id ?? null,
    },
    offCycle: db.offCycle.slice(-3).map((p) => ({
      id: p.id,
      kind: p.kind,
      label: p.label,
      amountMode: p.amountMode,
      amountLabel: p.amountLabel,
      refCount: p.refs.length,
      createdAt: p.createdAt,
    })),
    activeScopes: db.delegations.filter((d) => d.status === "active").map((d) => d.fn),
    allowlistedHosts: [
      "bank-sandbox.mizan.example",
      "wps-sandbox.mizan.example",
      "notify-sandbox.mizan.example",
    ],
    note: `Sensitive values are placeholders resolved only inside the enclave. LLM upgrade is ${
      llmEnabled
        ? "enabled for unmatched chat only"
        : "not configured — deterministic router active"
    }.`,
  };

  assertNoRawPrivateValues(ctx, db);
  return ctx;
}

/**
 * Defence in depth: verify the object the LLM would receive never carries a raw
 * IBAN, Emirates ID, email or sealed record. Throws rather than leaking.
 */
function assertNoRawPrivateValues(ctx: SanitizedContext, db: Db): void {
  const serialized = JSON.stringify(ctx);
  if (/AE\d{21}/.test(serialized)) {
    throw new Error("Sanitized context guard: raw IBAN pattern detected");
  }
  if (/784-\d{4}-\d{7}-\d/.test(serialized)) {
    throw new Error("Sanitized context guard: raw Emirates ID pattern detected");
  }
  if (/sealed:v1:/.test(serialized)) {
    throw new Error("Sanitized context guard: sealed blob detected");
  }
  if (serialized.includes("@nakhla.example")) {
    throw new Error("Sanitized context guard: raw email detected");
  }
  for (const record of db.employees) {
    if (serialized.includes(record.sealed)) {
      throw new Error("Sanitized context guard: raw record detected");
    }
  }
}
