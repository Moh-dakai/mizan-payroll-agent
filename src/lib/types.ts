export type EmployeeStatus = "active" | "onboarding" | "inactive";
export type VisaStatus = "ok" | "expiring" | "expired";
export type PayrollStatus = "pending_approval" | "paid";
export type AuditActor = "Founder" | "Agent" | "Enclave" | "Bank sandbox" | "System";
export type AuditOutcome = "ok" | "blocked" | "warning";
export type OffCycleKind = "bonus" | "reimbursement" | "offcycle";
export type AmountMode = "sealed" | "explicit";
export type DelegationStatus = "active" | "revoked";

export interface EmployeePublic {
  id: string;
  code: string;
  displayName: string;
  role: string;
  department: string;
  status: EmployeeStatus;
  startDate: string;
  visaStatus: VisaStatus;
  placeholders: string[];
  did: string;
  hasSealedRecord: true;
  bankLabel: string;
  createdAt: string;
}

export interface SealedEmployeeFields {
  fullName: string;
  emiratesId: string;
  iban: string;
  basicFils: number;
  housingFils: number;
  allowancesFils: number;
  deductionsFils: number;
  visaExpiry: string;
  contractEnd: string;
  email: string;
  bankName: string;
}

export interface PayrollLine {
  code: string;
  displayName: string;
  role: string;
  department: string;
  gross: string;
  deductions: string;
  net: string;
  iban: string;
  status: PayrollStatus;
  ref: string | null;
  payslipSent: boolean;
}

export interface PayrollTotals {
  headcount: number;
  grossFils: number;
  deductionsFils: number;
  netFils: number;
  employerCostFils: number;
  bankFeeFils: number;
}

export interface PayrollRun {
  id: string;
  label: string;
  periodStart: string;
  periodEnd: string;
  payDate: string;
  status: PayrollStatus;
  createdAt: string;
  approvedAt: string | null;
  lines: PayrollLine[];
  totals: PayrollTotals;
  wpsRef: string | null;
  wpsGeneratedAt: string | null;
  payslipsSentAt: string | null;
  contract: "tee:payroll_batch@0.1.0";
}

export interface OffCyclePayment {
  id: string;
  kind: OffCycleKind;
  label: string;
  employeeCodes: string[];
  displayNames: string[];
  amountMode: AmountMode;
  percent?: number;
  amountFils?: number;
  amountLabel: string;
  placeholders: string[];
  refs: string[];
  status: "paid";
  reason: string;
  createdAt: string;
}

export interface AuditEvent {
  id: string;
  ts: string;
  actor: AuditActor;
  action: string;
  target: string;
  host?: string;
  placeholders: string[];
  outcome: AuditOutcome;
  ref?: string;
  credits: number;
  detail: string;
}

export interface DelegationScope {
  id: string;
  fn: string;
  label: string;
  description: string;
  status: DelegationStatus;
  grantedAt: string;
}

export interface ContractInfo {
  name: string;
  tail: string;
  version: string;
  status: "active" | "disabled";
  functions: string[];
  summary: string;
}

export interface AllowlistedHost {
  host: string;
  purpose: string;
}

export interface AgentStep {
  tool: string;
  summary: string;
  credits: number;
  ms: number;
  placeholders?: string[];
  host?: string;
  status: "ok" | "blocked" | "warning";
}

export interface ChatMessage {
  id: string;
  role: "user" | "agent";
  text: string;
  ts: string;
  steps?: AgentStep[];
  pendingRunId?: string | null;
  payslipRunId?: string | null;
}

export interface OrgInfo {
  name: string;
  legalName: string;
  sector: string;
  city: string;
  wpsBank: string;
  headcount: number;
}

export interface AppStats {
  dids: number;
  employees: number;
  payrollRuns: number;
  payments: number;
  creditsUsed: number;
  totalNetPaidFils: number;
  auditEvents: number;
  activeScopes: number;
  llmEnabled: boolean;
}

export interface SanitizedEmployee {
  code: string;
  displayName: string;
  role: string;
  department: string;
  status: string;
  visaStatus: string;
  values: string[];
}

export interface SanitizedContext {
  assistant: {
    app: string;
    orgDid: string;
    agentDid: string;
    mode: "mock" | "live";
  };
  org: {
    name: string;
    sector: string;
    city: string;
    wpsBank: string;
    headcount: number;
  };
  policy: {
    canSee: string[];
    cannotSee: string[];
    guarantee: string;
  };
  employees: SanitizedEmployee[];
  payroll: {
    latestRuns: Array<{
      id: string;
      label: string;
      status: string;
      headcount: number;
      grossFils: number;
      deductionsFils: number;
      netFils: number;
      wpsRef: string | null;
      payslipsSentAt: string | null;
    }>;
    pendingRunId: string | null;
  };
  offCycle: Array<{
    id: string;
    kind: string;
    label: string;
    amountMode: string;
    amountLabel: string;
    refCount: number;
    createdAt: string;
  }>;
  activeScopes: string[];
  allowlistedHosts: string[];
  note: string;
}

export interface AppState {
  org: OrgInfo;
  orgDid: string;
  agentDid: string;
  mode: "mock" | "live";
  modeLabel: string;
  employees: EmployeePublic[];
  payrollRuns: PayrollRun[];
  offCycle: OffCyclePayment[];
  audit: AuditEvent[];
  delegations: DelegationScope[];
  hosts: AllowlistedHost[];
  contracts: ContractInfo[];
  chat: ChatMessage[];
  sanitizedContext: SanitizedContext;
  stats: AppStats;
  demoData: true;
}

export interface EmployeeRecord {
  id: string;
  code: string;
  displayName: string;
  role: string;
  department: string;
  status: EmployeeStatus;
  startDate: string;
  did: string;
  sealed: string;
  createdAt: string;
}

export interface DbCounters {
  audit: number;
  run: number;
  wallet: number;
}

export interface Db {
  org: OrgInfo;
  orgDid: string;
  agentDid: string;
  employees: EmployeeRecord[];
  payrollRuns: PayrollRun[];
  offCycle: OffCyclePayment[];
  audit: AuditEvent[];
  delegations: DelegationScope[];
  chat: ChatMessage[];
  counters: DbCounters;
}

export interface NewEmployeeInput {
  displayName: string;
  role: string;
  department: string;
  startDate?: string;
  fullName?: string;
  iban: string;
  emiratesId: string;
  basicFils: number;
  housingFils: number;
  allowancesFils: number;
  deductionsFils: number;
  visaExpiry: string;
  contractEnd: string;
  email: string;
  bankName: string;
}

export interface OffCycleInput {
  kind: OffCycleKind;
  codes: string[];
  percent?: number;
  amountFils?: number;
  label: string;
  reason?: string;
}

export interface PayrollPeriodInput {
  monthOffset?: number;
  label?: string;
  periodStart?: string;
  periodEnd?: string;
  payDate?: string;
}

export interface ValidationIssue {
  code: string;
  kind: "blocking" | "warning";
  message: string;
}
