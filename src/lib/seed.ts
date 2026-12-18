import { ORG } from "./config";
import {
  approvePayroll,
  computePayroll,
  createEmployee,
  createOffCycle,
  sendPayslips,
} from "./enclave";
import { didFor } from "./ids";
import type { Db, NewEmployeeInput } from "./types";

function isoDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function daysFromNow(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return isoDate(d);
}

function dateInMonth(offset: number, day: number, hour = 10): Date {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth() + offset, day, hour, 0, 0);
}

interface SeedSpec {
  name: string;
  role: string;
  department: string;
  basicAed: number;
  housingAed: number;
  allowancesAed: number;
  deductionsAed: number;
  email: string;
  ibanSeed: number;
  visaOffset: number;
}

const SPECS: SeedSpec[] = [
  {
    name: "Sara Al Mansoori",
    role: "Finance Manager",
    department: "Finance",
    basicAed: 18000,
    housingAed: 9000,
    allowancesAed: 2500,
    deductionsAed: 0,
    email: "sara.mansoori@nakhla.example",
    ibanSeed: 0,
    visaOffset: 640,
  },
  {
    name: "Omar Al Hashimi",
    role: "Operations Lead",
    department: "Operations",
    basicAed: 16000,
    housingAed: 7500,
    allowancesAed: 1500,
    deductionsAed: 0,
    email: "omar.hashimi@nakhla.example",
    ibanSeed: 1,
    visaOffset: 520,
  },
  {
    name: "Priya Nair",
    role: "Senior Accountant",
    department: "Finance",
    basicAed: 14000,
    housingAed: 6000,
    allowancesAed: 1200,
    deductionsAed: 0,
    email: "priya.nair@nakhla.example",
    ibanSeed: 2,
    visaOffset: 430,
  },
  {
    name: "Mohammed Farooq",
    role: "Sales Executive",
    department: "Sales",
    basicAed: 11000,
    housingAed: 5000,
    allowancesAed: 2000,
    deductionsAed: 0,
    email: "mohammed.farooq@nakhla.example",
    ibanSeed: 3,
    visaOffset: 380,
  },
  {
    name: "Lina Haddad",
    role: "HR & Admin Officer",
    department: "People",
    basicAed: 10000,
    housingAed: 4500,
    allowancesAed: 1000,
    deductionsAed: 500,
    email: "lina.haddad@nakhla.example",
    ibanSeed: 4,
    visaOffset: 300,
  },
  {
    name: "Ravi Menon",
    role: "Warehouse Supervisor",
    department: "Operations",
    basicAed: 7500,
    housingAed: 3000,
    allowancesAed: 800,
    deductionsAed: 0,
    email: "ravi.menon@nakhla.example",
    ibanSeed: 5,
    visaOffset: 20,
  },
  {
    name: "Aisha Al Suwaidi",
    role: "Marketing Executive",
    department: "Marketing",
    basicAed: 9000,
    housingAed: 4000,
    allowancesAed: 1000,
    deductionsAed: 0,
    email: "aisha.suwaidi@nakhla.example",
    ibanSeed: 6,
    visaOffset: 260,
  },
  {
    name: "Joseph Mathew",
    role: "Logistics Coordinator",
    department: "Operations",
    basicAed: 6500,
    housingAed: 2800,
    allowancesAed: 600,
    deductionsAed: 0,
    email: "joseph.mathew@nakhla.example",
    ibanSeed: 7,
    visaOffset: 210,
  },
];

function buildInput(spec: SeedSpec, index: number): NewEmployeeInput {
  const digits = String(331234567890123456 + spec.ibanSeed * 1000).padStart(21, "0");
  const emiratesId = `784-${String(1985 + index).slice(0, 4)}-${String(
    1234567 + index * 13,
  ).padStart(7, "0")}-${index % 10}`;
  return {
    displayName: spec.name,
    fullName: spec.name,
    role: spec.role,
    department: spec.department,
    startDate: daysFromNow(-(420 + index * 55)),
    iban: `AE${digits.slice(0, 21)}`,
    emiratesId,
    basicFils: spec.basicAed * 100,
    housingFils: spec.housingAed * 100,
    allowancesFils: spec.allowancesAed * 100,
    deductionsFils: spec.deductionsAed * 100,
    visaExpiry: daysFromNow(spec.visaOffset),
    contractEnd: daysFromNow(365 + index * 40),
    email: spec.email,
    bankName: "Sandbox Bank A",
  };
}

export async function seedDb(): Promise<Db> {
  const now = new Date();
  const db: Db = {
    org: ORG,
    orgDid: process.env.T3N_ORG_DID || didFor("org", "nakhla-foods-demo"),
    agentDid: process.env.T3N_AGENT_DID || didFor("agent", "mizan-agent"),
    employees: [],
    payrollRuns: [],
    offCycle: [],
    audit: [],
    delegations: [
      {
        id: "DEL-01",
        fn: "payroll.validate",
        label: "Validate payroll batch",
        description:
          "Read sealed records inside the enclave and return only blocking issues, warnings and counts.",
        status: "active",
        grantedAt: new Date(now.getTime() - 30 * 86_400_000).toISOString(),
      },
      {
        id: "DEL-02",
        fn: "payroll.compute",
        label: "Compute payroll",
        description:
          "Aggregate gross, deductions and net inside the enclave; return totals and placeholders only.",
        status: "active",
        grantedAt: new Date(now.getTime() - 30 * 86_400_000).toISOString(),
      },
      {
        id: "DEL-03",
        fn: "payroll.execute",
        label: "Execute payroll payouts",
        description:
          "Resolve placeholders and submit transfers to the allowlisted bank/WPS sandbox hosts.",
        status: "active",
        grantedAt: new Date(now.getTime() - 30 * 86_400_000).toISOString(),
      },
      {
        id: "DEL-04",
        fn: "employee.onboard",
        label: "Onboard employee records",
        description:
          "Write a sealed employee record into the private KV map; never return private fields.",
        status: "active",
        grantedAt: new Date(now.getTime() - 30 * 86_400_000).toISOString(),
      },
      {
        id: "DEL-05",
        fn: "payslips.dispatch",
        label: "Dispatch payslips",
        description:
          "Send sealed payslips through the allowlisted notification host without exposing emails.",
        status: "active",
        grantedAt: new Date(now.getTime() - 30 * 86_400_000).toISOString(),
      },
    ],
    chat: [],
    counters: { audit: 0, run: 0, wallet: 0 },
  };

  for (let i = 0; i < SPECS.length; i += 1) {
    const at = new Date(now.getTime() - (420 + i * 55) * 86_400_000);
    await createEmployee(db, buildInput(SPECS[i], i), at, { skipLiveT3: true });
  }

  for (const offset of [-2, -1]) {
    const computed = await computePayroll(
      db,
      { monthOffset: offset },
      dateInMonth(offset, 24),
      { skipLiveT3: true },
    );
    if (computed.ok && computed.run) {
      await approvePayroll(db, computed.run.id, dateInMonth(offset, 25));
      await sendPayslips(db, computed.run.id, dateInMonth(offset, 26));
    }
  }

  await createOffCycle(
    db,
    {
      kind: "reimbursement",
      codes: ["EMP-004"],
      amountFils: 125_000,
      label: "Client visit travel reimbursement",
      reason: "Client visit travel reimbursement",
    },
    dateInMonth(-1, 12),
  );

  db.chat.push({
    id: "MSG-SEED-01",
    role: "agent",
    text:
      "Marhaba. I am **Mizan**, your confidential payroll and HR agent for **Nakhla Foods Trading LLC**.\n\n" +
      "I can run monthly payroll, compute sealed bonuses and reimbursements, dispatch payslips, check compliance and walk you through audit events. " +
      "I only ever see directory metadata, aggregate totals and placeholder keys such as {{EMP-001.iban}} — salaries, IBANs, Emirates IDs, visa dates and emails stay sealed inside the enclave.\n\n" +
      "Try: **Run this month's payroll**, **Add 10% bonus for all**, **Reimburse Mohammed AED 1,250**, or **Check compliance**.",
    ts: new Date(now.getTime() - 60_000).toISOString(),
    steps: [],
  });

  return db;
}
