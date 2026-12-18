import { open, seal } from "./crypto";
import { aed, monthLabelFromOffset } from "./format";
import { didFor, placeholdersFor, ref } from "./ids";
import { PRIVATE_MAP } from "./config";
import {
  getT3Mode,
  t3AggregateBatch,
  t3StoreEmployeeRecord,
  t3ValidateBatch,
  type T3BatchProjection,
} from "./t3-live";
import type {
  AuditActor,
  AuditEvent,
  AuditOutcome,
  Db,
  DelegationScope,
  EmployeePublic,
  EmployeeRecord,
  NewEmployeeInput,
  OffCycleInput,
  OffCyclePayment,
  PayrollPeriodInput,
  PayrollRun,
  SealedEmployeeFields,
  ValidationIssue,
  VisaStatus,
} from "./types";

const DAY_MS = 86_400_000;
const PAYROLL_CONTRACT = "tee:payroll_batch@0.1.0";
const IBAN_RE = /^AE\d{21}$/;
const EID_RE = /^784-\d{4}-\d{7}-\d$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function dayStart(refDate: Date): number {
  return Date.UTC(refDate.getFullYear(), refDate.getMonth(), refDate.getDate());
}

function parseDay(iso: string): number {
  return new Date(`${iso}T00:00:00.000Z`).getTime();
}

function isoDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function daysUntil(iso: string, refDate: Date = new Date()): number {
  return Math.round((parseDay(iso) - dayStart(refDate)) / DAY_MS);
}

export function visaStatusFor(iso: string, refDate: Date = new Date()): VisaStatus {
  const days = daysUntil(iso, refDate);
  if (days < 0) return "expired";
  if (days <= 30) return "expiring";
  return "ok";
}

function makeId(db: Db): string {
  db.counters.audit += 1;
  return `AUD-${String(db.counters.audit).padStart(4, "0")}`;
}

interface AuditDraft {
  actor: AuditActor;
  action: string;
  target: string;
  host?: string;
  placeholders: string[];
  outcome: AuditOutcome;
  ref?: string;
  credits: number;
  detail: string;
  ts?: string;
}

function pushAudit(db: Db, draft: AuditDraft): AuditEvent {
  const event: AuditEvent = {
    id: makeId(db),
    ts: draft.ts ?? new Date().toISOString(),
    actor: draft.actor,
    action: draft.action,
    target: draft.target,
    host: draft.host,
    placeholders: draft.placeholders,
    outcome: draft.outcome,
    ref: draft.ref,
    credits: draft.credits,
    detail: draft.detail,
  };
  db.audit.push(event);
  return event;
}

export async function publicEmployee(record: EmployeeRecord): Promise<EmployeePublic> {
  const fields = await open<SealedEmployeeFields>(record.sealed);
  return {
    id: record.id,
    code: record.code,
    displayName: record.displayName,
    role: record.role,
    department: record.department,
    status: record.status,
    startDate: record.startDate,
    visaStatus: visaStatusFor(fields.visaExpiry),
    placeholders: placeholdersFor(record.code),
    did: record.did,
    hasSealedRecord: true,
    bankLabel: `${fields.bankName} ••••`,
    createdAt: record.createdAt,
  };
}

export function validateNewEmployee(input: NewEmployeeInput): {
  ok: boolean;
  errors: Record<string, string>;
} {
  const errors: Record<string, string> = {};

  if (!input.displayName?.trim()) errors.displayName = "Name is required";
  if (!input.role?.trim()) errors.role = "Role is required";
  if (!input.department?.trim()) errors.department = "Department is required";
  if (!IBAN_RE.test(input.iban ?? "")) {
    errors.iban = "IBAN must be AE followed by 21 digits";
  }
  if (!EID_RE.test(input.emiratesId ?? "")) {
    errors.emiratesId = "Emirates ID must look like 784-0000-0000000-0";
  }
  if (!Number.isFinite(input.basicFils) || input.basicFils <= 0) {
    errors.basicAed = "Basic salary must be greater than zero";
  }
  if (!Number.isFinite(input.housingFils) || input.housingFils < 0) {
    errors.housingAed = "Housing allowance cannot be negative";
  }
  if (!Number.isFinite(input.allowancesFils) || input.allowancesFils < 0) {
    errors.allowancesAed = "Allowances cannot be negative";
  }
  if (!Number.isFinite(input.deductionsFils) || input.deductionsFils < 0) {
    errors.deductionsAed = "Deductions cannot be negative";
  }
  const gross =
    (input.basicFils || 0) + (input.housingFils || 0) + (input.allowancesFils || 0);
  if (
    Number.isFinite(input.deductionsFils) &&
    input.deductionsFils >= 0 &&
    gross > 0 &&
    input.deductionsFils >= gross
  ) {
    errors.deductionsAed = "Deductions must be less than total gross pay";
  }
  const today = isoDate(new Date());
  if (!input.visaExpiry || Number.isNaN(parseDay(input.visaExpiry))) {
    errors.visaExpiry = "Visa expiry must be a valid date";
  } else if (input.visaExpiry < today) {
    errors.visaExpiry = "Visa expiry must be in the future";
  }
  if (!input.contractEnd || Number.isNaN(parseDay(input.contractEnd))) {
    errors.contractEnd = "Contract end must be a valid date";
  } else if (input.contractEnd < today) {
    errors.contractEnd = "Contract end must be in the future";
  }
  if (!EMAIL_RE.test(input.email ?? "")) {
    errors.email = "Enter a valid email address";
  }
  if (!input.bankName?.trim()) errors.bankName = "Bank is required";

  return { ok: Object.keys(errors).length === 0, errors };
}

export async function createEmployee(
  db: Db,
  input: NewEmployeeInput,
  at?: Date,
  opts?: { skipLiveT3?: boolean },
): Promise<{ ok: boolean; employee?: EmployeePublic; errors?: Record<string, string> }> {
  const validation = validateNewEmployee(input);
  const errors: Record<string, string> = { ...validation.errors };

  const existing = await Promise.all(
    db.employees.map(async (e) => open<SealedEmployeeFields>(e.sealed)),
  );
  if (existing.some((f) => f.iban === input.iban)) {
    errors.iban = "This IBAN is already registered";
  }
  if (existing.some((f) => f.emiratesId === input.emiratesId)) {
    errors.emiratesId = "This Emirates ID is already registered";
  }

  if (Object.keys(errors).length > 0) return { ok: false, errors };

  const nextNum =
    db.employees.reduce((max, e) => {
      const n = Number(e.code.split("-")[1] ?? 0);
      return Number.isFinite(n) ? Math.max(max, n) : max;
    }, 0) + 1;
  const code = `EMP-${String(nextNum).padStart(3, "0")}`;
  const timestamp = (at ?? new Date()).toISOString();
  const fields: SealedEmployeeFields = {
    fullName: input.fullName?.trim() || input.displayName.trim(),
    emiratesId: input.emiratesId,
    iban: input.iban,
    basicFils: input.basicFils,
    housingFils: input.housingFils,
    allowancesFils: input.allowancesFils,
    deductionsFils: input.deductionsFils,
    visaExpiry: input.visaExpiry,
    contractEnd: input.contractEnd,
    email: input.email,
    bankName: input.bankName,
  };

  const record: EmployeeRecord = {
    id: code,
    code,
    displayName: input.displayName.trim(),
    role: input.role.trim(),
    department: input.department.trim(),
    status: "active",
    startDate: input.startDate || isoDate(at ?? new Date()),
    did: didFor("employee", code),
    sealed: await seal(fields),
    createdAt: timestamp,
  };

  const mode = getT3Mode();
  let mapHost = PRIVATE_MAP;
  let detail =
    "Sealed employee record written to the private KV map; only directory metadata returned.";

  if (mode.mode === "live" && !opts?.skipLiveT3) {
    const t3Res = await t3StoreEmployeeRecord(code, record.sealed);
    mapHost = mode.mapName ?? PRIVATE_MAP;
    detail = `Sealed employee record written to live T3 private KV map (${mapHost}) via ${t3Res.contractName}; only directory metadata returned.`;
  }

  db.employees.push(record);

  pushAudit(db, {
    actor: "Enclave",
    action: "employee.onboard",
    target: code,
    host: mapHost,
    placeholders: placeholdersFor(code),
    outcome: "ok",
    credits: 8,
    detail,
    ts: timestamp,
  });

  return { ok: true, employee: await publicEmployee(record) };
}

function lastDayOfMonth(year: number, month: number): Date {
  return new Date(year, month + 1, 0);
}

function resolvePeriod(opts: PayrollPeriodInput, refDate: Date) {
  const offset = opts.monthOffset ?? 0;
  const base = new Date(refDate.getFullYear(), refDate.getMonth() + offset, 1);
  const year = base.getFullYear();
  const month = base.getMonth();
  const start = new Date(year, month, 1);
  const end = lastDayOfMonth(year, month);
  const label = opts.label ?? monthLabelFromOffset(offset, refDate);

  let payDate: Date;
  if (offset === 0) {
    const plusTwo = new Date(refDate.getFullYear(), refDate.getMonth(), refDate.getDate() + 2);
    payDate = plusTwo.getTime() < end.getTime() ? plusTwo : end;
  } else {
    payDate = new Date(year, month, 27);
  }

  return {
    label,
    periodStart: opts.periodStart ?? isoDate(start),
    periodEnd: opts.periodEnd ?? isoDate(end),
    payDate: opts.payDate ?? isoDate(payDate),
    runId: `PR-${year}-${String(month + 1).padStart(2, "0")}`,
  };
}

export async function computePayroll(
  db: Db,
  opts: PayrollPeriodInput = {},
  at?: Date,
  execOpts?: { skipLiveT3?: boolean },
): Promise<{
  ok: boolean;
  run?: PayrollRun;
  warnings?: ValidationIssue[];
  issues?: ValidationIssue[];
}> {
  const refDate = at ?? new Date();
  const timestamp = refDate.toISOString();
  const period = resolvePeriod(opts, refDate);
  const active = db.employees.filter((e) => e.status === "active");

  const issues: ValidationIssue[] = [];
  const computed: {
    record: EmployeeRecord;
    fields: SealedEmployeeFields;
    gross: number;
    net: number;
  }[] = [];

  for (const record of active) {
    const fields = await open<SealedEmployeeFields>(record.sealed);
    const gross = fields.basicFils + fields.housingFils + fields.allowancesFils;

    if (!IBAN_RE.test(fields.iban)) {
      issues.push({ code: record.code, kind: "blocking", message: "IBAN missing or invalid" });
    }
    if (!EID_RE.test(fields.emiratesId)) {
      issues.push({
        code: record.code,
        kind: "blocking",
        message: "Emirates ID missing or invalid",
      });
    }
    if (!EMAIL_RE.test(fields.email)) {
      issues.push({ code: record.code, kind: "blocking", message: "Email missing or invalid" });
    }
    if (!Number.isFinite(fields.basicFils) || fields.basicFils <= 0) {
      issues.push({ code: record.code, kind: "blocking", message: "Basic salary missing" });
    }
    if (daysUntil(fields.visaExpiry, refDate) < 0) {
      issues.push({ code: record.code, kind: "blocking", message: "Visa expired" });
    } else if (daysUntil(fields.visaExpiry, refDate) <= 30) {
      issues.push({ code: record.code, kind: "warning", message: "Visa expiring within 30 days" });
    }
    if (daysUntil(fields.contractEnd, refDate) < 0) {
      issues.push({ code: record.code, kind: "blocking", message: "Contract expired" });
    }
    if (gross > 0 && fields.deductionsFils > gross * 0.25) {
      issues.push({
        code: record.code,
        kind: "warning",
        message: "Deductions exceed 25% of gross pay",
      });
    }

    computed.push({ record, fields, gross, net: gross - fields.deductionsFils });
  }

  const blocking = issues.filter((i) => i.kind === "blocking");
  const warnings = issues.filter((i) => i.kind === "warning");

  if (blocking.length > 0) {
    pushAudit(db, {
      actor: "Enclave",
      action: "payroll.validate",
      target: period.runId,
      host: PAYROLL_CONTRACT,
      placeholders: ["{{batch.iban}}", "{{batch.emirates_id}}", "{{batch.visa}}"],
      outcome: "blocked",
      credits: 4,
      detail: `Validation blocked: ${blocking
        .map((i) => `${i.code} ${i.message}`)
        .join("; ")}.`,
      ts: timestamp,
    });
    return { ok: false, issues };
  }

  const headcount = computed.length;
  let grossFils = computed.reduce((s, c) => s + c.gross, 0);
  let deductionsFils = computed.reduce((s, c) => s + c.fields.deductionsFils, 0);
  let netFils = computed.reduce((s, c) => s + c.net, 0);
  let bankFeeFils = headcount * 200;
  let employerCostFils = grossFils + bankFeeFils;
  let contractHost = PAYROLL_CONTRACT;

  const mode = getT3Mode();
  if (mode.mode === "live" && !execOpts?.skipLiveT3) {
    const projections: T3BatchProjection[] = computed.map((c) => ({
      code: c.record.code,
      basic_fils: c.fields.basicFils,
      housing_fils: c.fields.housingFils,
      allowances_fils: c.fields.allowancesFils,
      deductions_fils: c.fields.deductionsFils,
      visa_expiring: daysUntil(c.fields.visaExpiry, refDate) <= 30,
      visa_expired: daysUntil(c.fields.visaExpiry, refDate) < 0,
      iban_valid: IBAN_RE.test(c.fields.iban),
    }));
    const t3Validation = await t3ValidateBatch(projections);
    if (!t3Validation.ok) {
      return {
        ok: false,
        issues: [{ code: "BATCH", kind: "blocking", message: "TEE contract blocked batch validation" }],
      };
    }
    const t3Agg = await t3AggregateBatch(projections);
    grossFils = t3Agg.gross_fils;
    deductionsFils = t3Agg.deductions_fils;
    netFils = t3Agg.net_fils;
    bankFeeFils = t3Agg.bank_fee_fils;
    employerCostFils = t3Agg.employer_cost_fils;
    contractHost = mode.contractName ?? PAYROLL_CONTRACT;
  }

  pushAudit(db, {
    actor: "Enclave",
    action: "payroll.validate",
    target: period.runId,
    host: contractHost,
    placeholders: ["{{batch.iban}}", "{{batch.emirates_id}}", "{{batch.visa}}", "{{batch.salary}}"],
    outcome: warnings.length > 0 ? "warning" : "ok",
    credits: 4,
    detail: `Validated ${headcount} sealed records inside the ${mode.mode === "live" && !execOpts?.skipLiveT3 ? "live T3 TEE" : "enclave"}: 0 blocking issues, ${warnings.length} warning(s).`,
    ts: timestamp,
  });

  pushAudit(db, {
    actor: "Enclave",
    action: "contract.invoke",
    target: "payroll_batch.computeBatch",
    host: contractHost,
    placeholders: ["{{batch.iban}}", "{{batch.salary}}", "{{batch.net}}", "{{batch.gross}}"],
    outcome: "ok",
    credits: 6,
    detail: `Computed sealed payroll batch${mode.mode === "live" && !execOpts?.skipLiveT3 ? " via T3 WASM contract" : ""}; returned aggregate totals and placeholders only.`,
    ts: timestamp,
  });

  const run: PayrollRun = {
    id: period.runId,
    label: period.label,
    periodStart: period.periodStart,
    periodEnd: period.periodEnd,
    payDate: period.payDate,
    status: "pending_approval",
    createdAt: timestamp,
    approvedAt: null,
    lines: computed.map((c) => ({
      code: c.record.code,
      displayName: c.record.displayName,
      role: c.record.role,
      department: c.record.department,
      gross: `{{${c.record.code}.gross}}`,
      deductions: `{{${c.record.code}.deductions}}`,
      net: `{{${c.record.code}.net}}`,
      iban: `{{${c.record.code}.iban}}`,
      status: "pending_approval",
      ref: null,
      payslipSent: false,
    })),
    totals: {
      headcount,
      grossFils,
      deductionsFils,
      netFils,
      employerCostFils,
      bankFeeFils,
    },
    wpsRef: null,
    wpsGeneratedAt: null,
    payslipsSentAt: null,
    contract: "tee:payroll_batch@0.1.0",
  };

  db.payrollRuns.push(run);
  db.counters.run += 1;

  return { ok: true, run, warnings };
}

export async function approvePayroll(
  db: Db,
  runId: string,
  at?: Date,
): Promise<{ ok: boolean; run?: PayrollRun; error?: string }> {
  const timestamp = (at ?? new Date()).toISOString();
  const run = db.payrollRuns.find((r) => r.id === runId);
  if (!run) return { ok: false, error: "Payroll run not found" };
  if (run.status === "paid") return { ok: false, error: "This payroll run is already paid" };

  const scope = db.delegations.find((d) => d.fn === "payroll.execute");
  if (!scope || scope.status === "revoked") {
    pushAudit(db, {
      actor: "Enclave",
      action: "delegation.check",
      target: "payroll.execute",
      host: PAYROLL_CONTRACT,
      placeholders: ["{{batch.iban}}", "{{batch.net}}"],
      outcome: "blocked",
      credits: 0,
      detail: "payroll.execute scope revoked; payout blocked before any transfer.",
      ts: timestamp,
    });
    return {
      ok: false,
      error:
        "Delegation scope payroll.execute is revoked. Restore it in the Delegation tab, then approve again.",
    };
  }

  const headcount = run.lines.length;

  pushAudit(db, {
    actor: "Enclave",
    action: "contract.invoke",
    target: "payroll_batch.executeBatch",
    host: PAYROLL_CONTRACT,
    placeholders: ["{{batch.iban}}", "{{batch.net}}", "{{batch.net}}"],
    outcome: "ok",
    credits: 3,
    detail: `Enclave resolved placeholders and prepared ${headcount} transfers.`,
    ts: timestamp,
  });

  const batchRef = ref("TX-");
  pushAudit(db, {
    actor: "Bank sandbox",
    action: "bank.transfer",
    target: run.id,
    host: "bank-sandbox.mizan.example",
    placeholders: ["{{batch.iban}}", "{{batch.net}}"],
    outcome: "ok",
    ref: batchRef,
    credits: 2,
    detail: "Batch payout accepted by sandbox bank (no real money moved).",
    ts: timestamp,
  });

  const wpsRef = ref("WPS-", 3);
  pushAudit(db, {
    actor: "Enclave",
    action: "wps.submit",
    target: run.id,
    host: "wps-sandbox.mizan.example",
    placeholders: ["{{batch.iban}}", "{{batch.gross}}", "{{batch.net}}", "{{batch.emirates_id}}"],
    outcome: "ok",
    ref: wpsRef,
    credits: 2,
    detail: "WPS SIF accepted by sandbox.",
    ts: timestamp,
  });

  run.lines = run.lines.map((line) => ({
    ...line,
    status: "paid",
    ref: ref("TX-"),
  }));
  run.status = "paid";
  run.approvedAt = timestamp;
  run.wpsRef = wpsRef;
  run.wpsGeneratedAt = timestamp;

  return { ok: true, run };
}

export async function sendPayslips(
  db: Db,
  runId: string,
  at?: Date,
): Promise<{ ok: boolean; run?: PayrollRun; already?: boolean; error?: string }> {
  const timestamp = (at ?? new Date()).toISOString();
  const run = db.payrollRuns.find((r) => r.id === runId);
  if (!run) return { ok: false, error: "Payroll run not found" };
  if (run.status !== "paid") {
    return { ok: false, error: "Payslips can only be sent after the payroll run is paid" };
  }
  if (run.payslipsSentAt) return { ok: true, already: true, run };

  run.lines = run.lines.map((line) => ({ ...line, payslipSent: true }));
  run.payslipsSentAt = timestamp;

  pushAudit(db, {
    actor: "Agent",
    action: "payslips.dispatch",
    target: run.id,
    host: "notify-sandbox.mizan.example",
    placeholders: ["{{batch.email}}", "{{batch.payslip}}"],
    outcome: "ok",
    credits: 1,
    detail: `Sealed payslips dispatched (simulated) to ${run.lines.length} employees; agent never saw email addresses.`,
    ts: timestamp,
  });

  return { ok: true, run };
}

export async function buildWpsFile(
  db: Db,
  runId: string,
): Promise<{ filename: string; content: string; ref: string } | null> {
  const run = db.payrollRuns.find((r) => r.id === runId);
  if (!run) return null;

  const exportRef = run.wpsRef ?? ref("WPS-", 3);
  const rows: string[] = [];
  for (const line of run.lines) {
    const record = db.employees.find((e) => e.code === line.code);
    if (!record) continue;
    const fields = await open<SealedEmployeeFields>(record.sealed);
    const gross = fields.basicFils + fields.housingFils + fields.allowancesFils;
    const net = gross - fields.deductionsFils;
    rows.push(
      [
        "EDR",
        line.code,
        fields.fullName,
        fields.iban,
        fields.emiratesId,
        String(gross),
        String(fields.deductionsFils),
        String(net),
        line.ref ?? `PS-${line.code}`,
      ].join(","),
    );
  }

  const header = [
    "MIZAN SANDBOX WPS SIF v1",
    db.org.name,
    `${run.periodStart}..${run.periodEnd}`,
    run.payDate,
    String(run.lines.length),
    String(run.totals.netFils),
    exportRef,
  ].join(",");

  const columns =
    "RecordType,EmployeeCode,FullName,IBAN,EmiratesID,GrossFils,DeductionsFils,NetFils,PayslipRef";

  pushAudit(db, {
    actor: "Founder",
    action: "wps.export",
    target: run.id,
    placeholders: ["{{batch.iban}}", "{{batch.salary}}", "{{batch.emirates_id}}"],
    outcome: "ok",
    ref: exportRef,
    credits: 1,
    detail: "Authorised founder exported sandbox WPS SIF from enclave (not sent to AI).",
  });

  return {
    filename: `mizan-wps-${run.id}-sandbox.csv`,
    content: [header, columns, ...rows].join("\n") + "\n",
    ref: exportRef,
  };
}

export async function createOffCycle(
  db: Db,
  input: OffCycleInput,
  at?: Date,
): Promise<{ ok: boolean; payment?: OffCyclePayment; error?: string }> {
  const timestamp = (at ?? new Date()).toISOString();
  const scope = db.delegations.find((d) => d.fn === "payroll.execute");
  if (!scope || scope.status === "revoked") {
    pushAudit(db, {
      actor: "Enclave",
      action: "delegation.check",
      target: "payroll.execute",
      host: PAYROLL_CONTRACT,
      placeholders: ["{{batch.iban}}", "{{batch.net}}"],
      outcome: "blocked",
      credits: 0,
      detail: "payroll.execute scope revoked; off-cycle payout blocked.",
      ts: timestamp,
    });
    return {
      ok: false,
      error:
        "Delegation scope payroll.execute is revoked. Restore it in the Delegation tab to pay off-cycle items.",
    };
  }

  const recipients = db.employees.filter(
    (e) => input.codes.includes(e.code) && e.status === "active",
  );
  if (recipients.length === 0) {
    return { ok: false, error: "No matching active employees for this payment" };
  }

  const placeholders: string[] = [];
  const refs: string[] = [];

  if (input.kind === "bonus") {
    const percent = input.percent ?? 10;
    for (const record of recipients) {
      placeholders.push(`{{${record.code}.bonus}}`);
      refs.push(ref("TX-"));
    }
    const payment: OffCyclePayment = {
      id: `OC-${String(db.offCycle.length + 1).padStart(4, "0")}`,
      kind: "bonus",
      label: input.label,
      employeeCodes: recipients.map((r) => r.code),
      displayNames: recipients.map((r) => r.displayName),
      amountMode: "sealed",
      percent,
      amountLabel: `${percent}% of sealed basic pay`,
      placeholders,
      refs,
      status: "paid",
      reason: input.reason ?? "Discretionary bonus approved by founder",
      createdAt: timestamp,
    };

    pushAudit(db, {
      actor: "Enclave",
      action: "contract.invoke",
      target: "payroll_batch.offCycle",
      host: PAYROLL_CONTRACT,
      placeholders: [`{{batch.bonus}}`, `{{batch.basic}}`],
      outcome: "ok",
      credits: 3,
      detail: `Computed a ${percent}% sealed bonus for ${recipients.length} employees; per-employee amounts never left the enclave.`,
      ts: timestamp,
    });
    pushAudit(db, {
      actor: "Bank sandbox",
      action: "bank.transfer",
      target: payment.id,
      host: "bank-sandbox.mizan.example",
      placeholders: ["{{batch.iban}}", "{{batch.bonus}}"],
      outcome: "ok",
      ref: refs[0],
      credits: 2,
      detail: "Off-cycle bonus batch accepted by sandbox bank (no real money moved).",
      ts: timestamp,
    });

    db.offCycle.push(payment);
    return { ok: true, payment };
  }

  const amountFils = input.amountFils ?? 0;
  if (!Number.isFinite(amountFils) || amountFils <= 0) {
    return { ok: false, error: "A positive amount is required for an explicit payment" };
  }

  for (const record of recipients) {
    placeholders.push(`{{${record.code}.reimbursement}}`);
    refs.push(ref("TX-"));
  }

  const payment: OffCyclePayment = {
    id: `OC-${String(db.offCycle.length + 1).padStart(4, "0")}`,
    kind: input.kind,
    label: input.label,
    employeeCodes: recipients.map((r) => r.code),
    displayNames: recipients.map((r) => r.displayName),
    amountMode: "explicit",
    amountFils,
    amountLabel: aed(amountFils),
    placeholders,
    refs,
    status: "paid",
    reason: input.reason ?? "Founder-approved off-cycle payment",
    createdAt: timestamp,
  };

  pushAudit(db, {
    actor: "Enclave",
    action: "contract.invoke",
    target: "payroll_batch.offCycle",
    host: PAYROLL_CONTRACT,
    placeholders: ["{{batch.iban}}", "{{batch.amount}}"],
    outcome: "ok",
    credits: 3,
    detail: `Prepared ${input.kind} batch for ${recipients.length} employee(s); transfer routed to the allowlisted bank host.`,
    ts: timestamp,
  });
  pushAudit(db, {
    actor: "Bank sandbox",
    action: "bank.transfer",
    target: payment.id,
    host: "bank-sandbox.mizan.example",
    placeholders: ["{{batch.iban}}", "{{batch.amount}}"],
    outcome: "ok",
    ref: refs[0],
    credits: 2,
    detail: "Off-cycle payout accepted by sandbox bank (no real money moved).",
    ts: timestamp,
  });

  db.offCycle.push(payment);
  return { ok: true, payment };
}

export function toggleDelegation(
  db: Db,
  id: string,
  at?: Date,
): { ok: boolean; scope?: DelegationScope; error?: string } {
  const timestamp = (at ?? new Date()).toISOString();
  const scope = db.delegations.find((d) => d.id === id);
  if (!scope) return { ok: false, error: "Delegation scope not found" };

  scope.status = scope.status === "active" ? "revoked" : "active";

  pushAudit(db, {
    actor: "Founder",
    action: "delegation.updated",
    target: scope.fn,
    placeholders: [],
    outcome: "ok",
    credits: 0,
    detail: `${scope.fn} scope ${scope.status === "active" ? "restored" : "revoked"} by founder.`,
    ts: timestamp,
  });

  return { ok: true, scope };
}
