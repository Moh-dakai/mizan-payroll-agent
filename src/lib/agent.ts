import { randomUUID } from "node:crypto";
import { buildAppState } from "./appstate";
import {
  approvePayroll,
  computePayroll,
  createOffCycle,
  publicEmployee,
  sendPayslips as enclaveSendPayslips,
} from "./enclave";
import { aed, monthLabelFromOffset } from "./format";
import { llmEnabled, llmReply } from "./llm";
import { buildSanitizedContext } from "./sanitized";
import { loadDb, saveDb } from "./store";
import type {
  AgentStep,
  AppState,
  AuditEvent,
  ChatMessage,
  Db,
  PayrollRun,
} from "./types";

interface RouteResult {
  text: string;
  pendingRunId?: string | null;
  payslipRunId?: string | null;
  synthSteps?: AgentStep[];
  ok?: boolean;
}

function nowIso(): string {
  return new Date().toISOString();
}

function stepTool(event: AuditEvent): string {
  return event.action === "contract.invoke" ? event.target : event.action;
}

function stepsFromAudits(audits: AuditEvent[]): AgentStep[] {
  return audits.map((a) => ({
    tool: stepTool(a),
    summary: a.detail,
    credits: a.credits,
    ms: 20 + a.credits * 8,
    placeholders: a.placeholders,
    host: a.host,
    status: a.outcome,
  }));
}

function synthStep(
  tool: string,
  summary: string,
  status: AgentStep["status"] = "ok",
): AgentStep {
  return { tool, summary, credits: 0, ms: 24, status };
}

function toChatMessage(result: RouteResult, audits: AuditEvent[]): ChatMessage {
  return {
    id: randomUUID(),
    role: "agent",
    text: result.text,
    ts: nowIso(),
    steps: result.synthSteps ?? stepsFromAudits(audits),
    pendingRunId: result.pendingRunId ?? null,
    payslipRunId: result.payslipRunId ?? null,
  };
}

function userMessage(text: string): ChatMessage {
  return { id: randomUUID(), role: "user", text, ts: nowIso() };
}

function latestPending(db: Db): PayrollRun | undefined {
  return [...db.payrollRuns].reverse().find((r) => r.status === "pending_approval");
}

function latestPaid(db: Db): PayrollRun | undefined {
  return [...db.payrollRuns].reverse().find((r) => r.status === "paid");
}

function displayFor(db: Db, code: string): string {
  return db.employees.find((e) => e.code === code)?.displayName ?? code;
}

function refsLine(run: PayrollRun): string {
  const refs = run.lines.map((l) => l.ref).filter((r): r is string => Boolean(r));
  const shown = refs.slice(0, 3).join(", ");
  return refs.length > 3 ? `${shown} (+${refs.length - 3} more)` : shown || "pending";
}

async function approveFlow(db: Db, runId?: string): Promise<RouteResult> {
  const run = runId
    ? db.payrollRuns.find((r) => r.id === runId)
    : latestPending(db);

  if (!run) {
    const paid = latestPaid(db);
    if (paid) {
      return {
        ok: false,
        text: `There is no payroll awaiting approval. **${paid.label}** is already paid${
          paid.payslipsSentAt ? " and its payslips were dispatched" : ""
        }. Ask me to run this month's payroll for a new batch.`,
        synthSteps: [
          synthStep("agent.state", "Checked payroll runs; no pending approval found."),
        ],
      };
    }
    return {
      ok: false,
      text: "There is no payroll run to approve yet. Ask me to **run this month's payroll** first.",
      synthSteps: [synthStep("agent.state", "No payroll runs exist yet.")],
    };
  }

  const result = await approvePayroll(db, run.id);
  if (!result.ok) {
    return {
      ok: false,
      text:
        `**Payout blocked.** ${result.error}\n\n` +
        `No money moved. **${run.label}** is still awaiting founder approval. ` +
        `The enclave refused before resolving any placeholders.`,
      pendingRunId: run.id,
    };
  }

  const paidRun = result.run ?? run;
  return {
    ok: true,
    text:
      `**Payroll executed.** ${paidRun.totals.headcount} transfers for **${paidRun.label}** were accepted by the sandbox bank.\n\n` +
      `Net paid: **${aed(paidRun.totals.netFils)}**\n` +
      `Transfer refs: ${refsLine(paidRun)}\n` +
      `WPS ref: **${paidRun.wpsRef ?? "pending"}**\n\n` +
      `The enclave resolved every placeholder internally. I only saw aggregate totals and refs. ` +
      `You can send the sealed payslips now.`,
    pendingRunId: null,
    payslipRunId: paidRun.id,
  };
}

async function payrollFlow(db: Db): Promise<RouteResult> {
  const pending = latestPending(db);
  if (pending) {
    return {
      text:
        `**${pending.label}** payroll is already computed and awaiting your approval.\n\n` +
        `Headcount: ${pending.totals.headcount} · Net: **${aed(pending.totals.netFils)}**\n\n` +
        `Approve it below, or review the placeholder lines in the Payroll tab.`,
      pendingRunId: pending.id,
      synthSteps: [
        synthStep("agent.state", "Found an existing pending payroll run; no recompute."),
      ],
    };
  }

  const label = monthLabelFromOffset(0);
  const paidCurrent = db.payrollRuns.find(
    (r) => r.label === label && r.status === "paid",
  );
  if (paidCurrent) {
    return {
      text:
        `**${label}** payroll has already been executed.\n\n` +
        `Net paid: **${aed(paidCurrent.totals.netFils)}** · WPS ref: ${paidCurrent.wpsRef ?? "—"}\n\n` +
        `If you need to pay something extra this month, ask for an **off-cycle bonus** or **reimbursement**.`,
      synthSteps: [
        synthStep("agent.state", "Found a paid run for the current month; no recompute."),
      ],
    };
  }

  const activeCount = db.employees.filter((e) => e.status === "active").length;
  const result = await computePayroll(db, { monthOffset: 0 });

  if (!result.ok || !result.run) {
    const blocking = (result.issues ?? []).filter((i) => i.kind === "blocking");
    return {
      ok: false,
      text:
        `**Validation blocked this payroll run.**\n\n` +
        blocking
          .map((i) => `- ${i.code}: ${i.message}`)
          .join("\n") +
        `\n\nNo totals were computed and nothing was paid. Fix the flagged records in the Team tab, then ask me to run payroll again.`,
    };
  }

  const run = result.run;
  const warnings = result.warnings ?? [];
  const warningLines = warnings
    .map((w) => `- ${displayFor(db, w.code)} (${w.code}): ${w.message}`)
    .join("\n");

  return {
    text:
      `**${run.label} payroll computed.**\n\n` +
      `Validated **${run.totals.headcount} of ${activeCount}** active employees inside the enclave.` +
      (warnings.length > 0
        ? `\n\nWarnings (non-blocking):\n${warningLines}`
        : "\n\nNo blocking issues and no warnings.") +
      `\n\nGross: **${aed(run.totals.grossFils)}**\n` +
      `Deductions: ${aed(run.totals.deductionsFils)}\n` +
      `Net: **${aed(run.totals.netFils)}**\n` +
      `Bank fee: ${aed(run.totals.bankFeeFils)}\n` +
      `Employer cost: ${aed(run.totals.employerCostFils)}\n\n` +
      `This is **awaiting your approval** (${run.id}). I handled placeholder keys only — no salary, IBAN or Emirates ID entered my context.`,
    pendingRunId: run.id,
  };
}

function parseMonthName(lower: string): string | null {
  const months = [
    "january",
    "february",
    "march",
    "april",
    "may",
    "june",
    "july",
    "august",
    "september",
    "october",
    "november",
    "december",
  ];
  const found = months.find((m) => lower.includes(m));
  return found ? found[0].toUpperCase() + found.slice(1) : null;
}

async function payslipsFlow(db: Db): Promise<RouteResult> {
  const monthName = parseMonthName(db.chat[db.chat.length - 1]?.text.toLowerCase() ?? "");
  const run = monthName
    ? [...db.payrollRuns]
        .reverse()
        .find((r) => r.label.startsWith(monthName) && r.status === "paid")
    : latestPaid(db);

  if (!run) {
    return {
      ok: false,
      text: "No paid payroll run is available yet. Ask me to **run payroll** and approve it first.",
      synthSteps: [synthStep("agent.state", "No paid payroll run found.")],
    };
  }

  const result = await enclaveSendPayslips(db, run.id);
  if (!result.ok) {
    return {
      ok: false,
      text: `I could not send payslips: ${result.error}.`,
    };
  }
  if (result.already) {
    return {
      text: `Payslips for **${run.label}** were already dispatched${run.payslipsSentAt ? ` on ${run.payslipsSentAt.slice(0, 10)}` : ""}. No duplicate send was made.`,
      synthSteps: [synthStep("agent.state", "Payslips already sent; no duplicate dispatch.")],
    };
  }

  return {
    text:
      `**Payslips dispatched.** ${run.lines.length} sealed payslips for **${run.label}** were sent through the sandbox notification host.\n\n` +
      `The enclave resolved each email address internally; I never saw an inbox. The run's WPS ref is ${run.wpsRef ?? "—"}.`,
    payslipRunId: null,
  };
}

async function bonusFlow(db: Db, lower: string): Promise<RouteResult> {
  const percentMatch = lower.match(/(\d+(?:\.\d+)?)\s*%/);
  const percent = percentMatch ? Number(percentMatch[1]) : 10;
  const active = db.employees.filter((e) => e.status === "active");
  const publicList = await Promise.all(active.map(publicEmployee));

  const wantsAll = /all|everyone|team|every employee|all staff|whole team/.test(lower);
  let recipients = publicList;
  if (!wantsAll) {
    const named = publicList.filter((e) => {
      const first = e.displayName.split(" ")[0].toLowerCase();
      return lower.includes(first) || lower.includes(e.displayName.toLowerCase());
    });
    if (named.length > 0) recipients = named;
  }

  if (recipients.length === 0) {
    return {
      ok: false,
      text: `I could not match a recipient. Available employees: ${publicList
        .map((e) => e.displayName)
        .join(", ")}.`,
      synthSteps: [synthStep("enclave.readDirectory", "Matched recipients against public directory only.")],
    };
  }

  const label =
    recipients.length === publicList.length
      ? `${percent}% bonus for all employees`
      : `${percent}% bonus for ${recipients.map((r) => r.displayName).join(", ")}`;

  const result = await createOffCycle(db, {
    kind: "bonus",
    codes: recipients.map((r) => r.code),
    percent,
    label,
    reason: "Discretionary bonus approved by founder",
  });

  if (!result.ok || !result.payment) {
    return {
      ok: false,
      text: `**Bonus blocked.** ${result.error ?? "The enclave refused the batch."}\n\nNo money moved.`,
    };
  }

  const payment = result.payment;
  return {
    text:
      `**Sealed bonus batch paid.**\n\n` +
      `Recipients: **${payment.displayNames.length}** (${payment.displayNames.join(", ")})\n` +
      `Basis: **${payment.amountLabel}**, computed from each sealed basic salary inside the enclave.\n` +
      `Transfers: ${payment.refs.length} · refs ${payment.refs.slice(0, 3).join(", ")}${
        payment.refs.length > 3 ? ` (+${payment.refs.length - 3} more)` : ""
      }\n\n` +
      `Per-employee amounts are not disclosed to me or the dashboard — only the basis and the aggregate ref count.`,
    pendingRunId: null,
  };
}

async function reimbursementFlow(db: Db, lower: string, text: string): Promise<RouteResult> {
  const amountMatch = text.match(/(?:aed|dhs?)?\s*([0-9][0-9,]*(?:\.\d+)?)/i);
  if (!amountMatch) {
    return {
      ok: false,
      text: "Tell me the amount to reimburse, for example: **Reimburse Mohammed AED 1,250 for client visit**.",
      synthSteps: [synthStep("agent.router", "No amount found in the request.")],
    };
  }
  const amount = Number(amountMatch[1].replace(/,/g, ""));
  const amountFils = Math.round(amount * 100);
  if (!Number.isFinite(amountFils) || amountFils <= 0) {
    return {
      ok: false,
      text: "That amount does not look valid. Use a positive AED figure such as 1,250.",
      synthSteps: [synthStep("agent.router", "Rejected a non-positive amount.")],
    };
  }

  const active = db.employees.filter((e) => e.status === "active");
  const publicList = await Promise.all(active.map(publicEmployee));
  const matches = publicList.filter((e) => {
    const first = e.displayName.split(" ")[0].toLowerCase();
    return lower.includes(first) || lower.includes(e.displayName.toLowerCase());
  });

  if (matches.length === 0) {
    return {
      ok: false,
      text: `Which employee should receive this? Available: ${publicList
        .map((e) => e.displayName)
        .join(", ")}.`,
      synthSteps: [synthStep("enclave.readDirectory", "No directory match for the named employee.")],
    };
  }

  const employee = matches[0];
  const kind = /advance/.test(lower) ? "offcycle" : "reimbursement";
  const result = await createOffCycle(db, {
    kind,
    codes: [employee.code],
    amountFils,
    label: kind === "offcycle" ? "Off-cycle advance" : "Off-cycle reimbursement",
    reason: text.slice(0, 140),
  });

  if (!result.ok || !result.payment) {
    return {
      ok: false,
      text: `**Off-cycle payment blocked.** ${result.error ?? "The enclave refused the payment."}\n\nNo money moved.`,
    };
  }

  const payment = result.payment;
  return {
    text:
      `**Off-cycle ${kind === "offcycle" ? "advance" : "reimbursement"} paid.**\n\n` +
      `${employee.displayName} (${employee.code}) received **${payment.amountLabel}** through the sandbox bank.\n` +
      `Ref: ${payment.refs[0]}\n\n` +
      `The destination IBAN stayed sealed inside the enclave; I only saw the employee code and the amount you provided.`,
    pendingRunId: null,
  };
}

async function complianceFlow(db: Db): Promise<RouteResult> {
  const employees = await Promise.all(db.employees.map(publicEmployee));
  const expiring = employees.filter((e) => e.visaStatus === "expiring");
  const expired = employees.filter((e) => e.visaStatus === "expired");
  const lastValidate = [...db.audit]
    .reverse()
    .find((a) => a.action === "payroll.validate");

  const lines = employees.map(
    (e) =>
      `- ${e.displayName} (${e.code}): visa ${e.visaStatus}${
        e.status !== "active" ? `, status ${e.status}` : ""
      }`,
  );

  return {
    text:
      `**Compliance snapshot.**\n\n` +
      `Directory: ${employees.length} employees · ${expiring.length} visa(s) expiring within 30 days · ${expired.length} expired.\n\n` +
      lines.join("\n") +
      (expiring.length > 0
        ? `\n\n**Action needed:** ${expiring
            .map((e) => `${e.displayName} (${e.code})`)
            .join(", ")} — visa expires within 30 days. This is a warning, not a payroll block; an expired visa would block the run.`
        : "\n\nNo visa warnings.") +
      `\n\nLast validation: ${
        lastValidate
          ? `${lastValidate.outcome} — ${lastValidate.detail}`
          : "no payroll validation has run yet."
      }`,
    synthSteps: [
      synthStep(
        "enclave.readDirectory",
        "Read directory metadata and visa status flags only; no dates or document values.",
        expiring.length > 0 || expired.length > 0 ? "warning" : "ok",
      ),
    ],
  };
}

function auditFlow(db: Db): RouteResult {
  const credits = db.audit.reduce((s, a) => s + a.credits, 0);
  const breakdown = db.audit.reduce<Record<string, number>>((acc, a) => {
    acc[a.action] = (acc[a.action] ?? 0) + 1;
    return acc;
  }, {});
  const recent = [...db.audit].slice(-3).reverse();

  return {
    text:
      `**Audit summary.**\n\n` +
      `Events: ${db.audit.length} · Credits consumed: ${credits} (simulated in mock mode)\n` +
      `Actions: ${Object.entries(breakdown)
        .map(([k, v]) => `${k} ×${v}`)
        .join(", ")}\n\n` +
      `Recent:\n${recent
        .map(
          (a) =>
            `- ${a.ts.slice(0, 16).replace("T", " ")} · ${a.actor} · ${a.action} · ${a.outcome}`,
        )
        .join("\n")}\n\n` +
      `Every sensitive field is recorded as a **placeholder key only**. No salary, IBAN, Emirates ID or email value was ever returned to me.`,
    synthSteps: [
      synthStep("enclave.readAudit", "Read the append-only audit trail; values are placeholder keys only."),
    ],
  };
}

async function teamFlow(db: Db): Promise<RouteResult> {
  const employees = await Promise.all(db.employees.map(publicEmployee));
  return {
    text:
      `**Team directory.** ${employees.length} employees.\n\n` +
      employees
        .map(
          (e) =>
            `- ${e.displayName} — ${e.role}, ${e.department} · ${e.status} · visa ${e.visaStatus} · ${e.code}`,
        )
        .join("\n") +
      `\n\nTo add someone, open **Team → Add employee**. The form writes straight to the enclave; I never receive the values.`,
    synthSteps: [
      synthStep("enclave.readDirectory", "Read public directory metadata only."),
    ],
  };
}

function onboardingFlow(): RouteResult {
  return {
    text:
      `**Add an employee from Team → Add employee.**\n\n` +
      `The form writes straight to the enclave, so I never see the values. You will need:\n` +
      `- IBAN: AE followed by 21 digits\n` +
      `- Emirates ID: 784-0000-0000000-0\n` +
      `- Basic, housing and allowance figures in AED\n` +
      `- Visa expiry and contract end dates\n` +
      `- A work email and bank\n\n` +
      `Once saved, the new hire appears in the directory and is included in the next payroll run.`,
    synthSteps: [synthStep("agent.router", "Directed HR to the sealed Add employee form.")],
  };
}

function delegationFlow(db: Db): RouteResult {
  return {
    text:
      `**Delegation scopes.**\n\n` +
      db.delegations
        .map((d) => `- ${d.fn} — ${d.status} (granted ${d.grantedAt.slice(0, 10)})`)
        .join("\n") +
      `\n\nThese are scoped grants from the founder DID to the Mizan agent DID. Revoke them in the **Delegation** tab. ` +
      `Revoking \`payroll.execute\` blocks payouts and off-cycle payments before any transfer; the enclave logs a blocked audit event.\n\n` +
      `Outbound traffic is restricted to the allowlisted sandbox hosts.`,
    synthSteps: [synthStep("enclave.readDelegations", "Read scopes and allowlisted hosts; no state change.")],
  };
}

function helpFlow(): RouteResult {
  return {
    text:
      `**Mizan capabilities.**\n\n` +
      `- **Run payroll** — validate, compute and prepare a sealed batch for approval\n` +
      `- **Approve** — execute the pending batch and generate the WPS ref\n` +
      `- **Send payslips** — dispatch sealed payslips through the sandbox\n` +
      `- **Bonus / reimbursement** — sealed or explicit off-cycle payments\n` +
      `- **Check compliance** — visa flags and validation status\n` +
      `- **Show audit summary** — credits, actions and recent events\n` +
      `- **Team** — directory and onboarding help\n\n` +
      `Example: "Run this month's payroll", "Add 10% bonus for all", "Reimburse Mohammed AED 1,250", "Check compliance".`,
    synthSteps: [synthStep("agent.router", "Matched a help/greeting intent.")],
  };
}

async function fallbackFlow(db: Db, text: string): Promise<RouteResult> {
  const enabled = llmEnabled();
  if (enabled) {
    const ctx = await buildSanitizedContext(db, true);
    const history = db.chat
      .slice(-6)
      .map((m) => ({ role: m.role, text: m.text }));
    const reply = await llmReply(text, ctx, history);
    if (reply) {
      return {
        text: reply,
        synthSteps: [
          synthStep("llm.chat (sanitized)", "General chat answered with sanitized context only."),
        ],
      };
    }
  }
  return {
    text:
      `I did not catch a payroll command there.\n\n` +
      `Try **Run this month's payroll**, **Add 10% bonus for all**, **Reimburse Mohammed AED 1,250**, **Send payslips**, **Check compliance**, or **Show audit summary**.`,
    synthSteps: [
      synthStep(
        enabled ? "llm.chat (sanitized)" : "agent.router",
        enabled
          ? "LLM upgrade unavailable or returned no reply; deterministic fallback used."
          : "No LLM configured; deterministic router fallback.",
      ),
    ],
  };
}

async function route(db: Db, text: string): Promise<RouteResult> {
  const lower = text.toLowerCase();

  const wantsApprove =
    /\bapprove\b/.test(lower) ||
    /^\s*(yes|confirm)\s*[.!]?\s*$/.test(lower) ||
    (/\bexecute\b/.test(lower) && !/execute\s+payroll/.test(lower));

  if (wantsApprove) return approveFlow(db);

  if (/payslip|send.*slip|salary slip/.test(lower)) {
    return payslipsFlow(db);
  }

  const wantsPayroll =
    /(run|process|do|start|execute).*(payroll|salar|wps|pay)\b/.test(lower) ||
    /payroll.*(run|month)/.test(lower);
  if (wantsPayroll) return payrollFlow(db);

  if (/bonus|incentive/.test(lower)) {
    return bonusFlow(db, lower);
  }

  if (/reimburse|expense|client dinner|off[- ]?cycle|advance/.test(lower)) {
    return reimbursementFlow(db, lower, text);
  }

  if (
    /compliance|validate|check.*(employee|payroll|visa|document|issue)|payroll.*(health|check)|any issue/.test(
      lower,
    )
  ) {
    return complianceFlow(db);
  }

  if (/audit|what did you (see|access)|access log|activity|log|privacy/.test(lower)) {
    return auditFlow(db);
  }

  if (/add employee|onboard|new hire|hire/.test(lower)) {
    return onboardingFlow();
  }

  if (/delegat|revoke|permission|scope/.test(lower)) {
    return delegationFlow(db);
  }

  if (/team|employee|roster|headcount|staff|who works/.test(lower)) {
    return teamFlow(db);
  }

  if (
    /help|hello|\bhi\b|\bhey\b|salam|marhaba|thanks|thank you|what can you do|capabilit/.test(
      lower,
    )
  ) {
    return helpFlow();
  }

  return fallbackFlow(db, text);
}

export async function handleChat(
  message: string,
): Promise<{ message: ChatMessage; state: AppState }> {
  const db = await loadDb();
  const text = message.trim();
  db.chat.push(userMessage(text));
  const before = db.audit.length;
  const result = await route(db, text);
  const audits = db.audit.slice(before);
  const reply = toChatMessage(result, audits);
  db.chat.push(reply);
  await saveDb(db);
  return { message: reply, state: await buildAppState(db) };
}

export async function approveRun(
  runId?: string,
): Promise<{ ok: boolean; message: ChatMessage; state: AppState }> {
  const db = await loadDb();
  db.chat.push(userMessage("Approve & execute payroll"));
  const before = db.audit.length;
  const result = await approveFlow(db, runId);
  const audits = db.audit.slice(before);
  const reply = toChatMessage(result, audits);
  db.chat.push(reply);
  await saveDb(db);
  return { ok: result.ok !== false, message: reply, state: await buildAppState(db) };
}

export async function sendPayslips(
  runId: string,
): Promise<{ ok: boolean; message: ChatMessage; state: AppState }> {
  const db = await loadDb();
  db.chat.push(userMessage("Send payslips"));
  const run = db.payrollRuns.find((r) => r.id === runId);
  const before = db.audit.length;

  let result: RouteResult;
  if (!run) {
    result = {
      ok: false,
      text: "That payroll run was not found. Pick a paid run in the Payroll tab.",
      synthSteps: [synthStep("agent.state", "Payroll run not found.")],
    };
  } else if (run.status !== "paid") {
    result = {
      ok: false,
      text: `Payslips for **${run.label}** can only be sent after the run is paid. Approve it first.`,
      synthSteps: [synthStep("agent.state", "Run is not paid yet; payslips blocked.")],
    };
  } else {
    const sent = await enclaveSendPayslips(db, run.id);
    result = sent.ok
      ? {
          ok: true,
          text: sent.already
            ? `Payslips for **${run.label}** were already dispatched.`
            : `**Payslips dispatched.** ${run.lines.length} sealed payslips for **${run.label}** were sent through the sandbox notification host. I never saw an email address.`,
        }
      : { ok: false, text: `I could not send payslips: ${sent.error}.` };
  }

  const audits = db.audit.slice(before);
  const reply = toChatMessage(result, audits);
  db.chat.push(reply);
  await saveDb(db);
  return { ok: result.ok !== false, message: reply, state: await buildAppState(db) };
}
