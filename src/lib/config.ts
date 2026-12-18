import type { AllowlistedHost, ContractInfo, OrgInfo } from "./types";

export const ORG: OrgInfo = {
  name: "Nakhla Foods Trading LLC",
  legalName: "Nakhla Foods Trading L.L.C.",
  sector: "Food distribution",
  city: "Dubai, UAE",
  wpsBank: "Sandbox Bank A (WPS sandbox)",
  headcount: 8,
};

export const ALLOWLISTED_HOSTS: AllowlistedHost[] = [
  {
    host: "bank-sandbox.mizan.example",
    purpose: "Outbound salary and off-cycle transfers (sandbox)",
  },
  {
    host: "wps-sandbox.mizan.example",
    purpose: "WPS SIF submission (sandbox)",
  },
  {
    host: "notify-sandbox.mizan.example",
    purpose: "Payslip dispatch (simulated email)",
  },
];

export const CONTRACTS: ContractInfo[] = [
  {
    name: "tee:payroll_batch",
    tail: "payroll_batch",
    version: "0.1.0",
    status: "active",
    functions: ["validateBatch", "computeBatch", "executeBatch"],
    summary:
      "Sealed payroll contract. Validates, computes and executes a batch without returning per-employee values to the caller.",
  },
  {
    name: "tee:employee_vault",
    tail: "employee_vault",
    version: "0.1.0",
    status: "active",
    functions: ["storeRecord", "check", "aggregate"],
    summary:
      "Sealed employee record store. Writes encrypted records into the private KV map and answers only aggregate or boolean checks.",
  },
];

export const PRIVATE_MAP = "z:nakhla-foods-demo:employees";
