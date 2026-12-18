import { ALLOWLISTED_HOSTS, CONTRACTS } from "./config";
import { publicEmployee } from "./enclave";
import { buildSanitizedContext } from "./sanitized";
import { getT3Mode } from "./t3-live";
import type { AppState, Db } from "./types";

export async function buildAppState(db: Db): Promise<AppState> {
  const modeInfo = getT3Mode();
  const llmEnabled = Boolean(process.env.LLM_API_KEY);
  const employees = await Promise.all(db.employees.map(publicEmployee));
  const creditsUsed = db.audit.reduce((sum, event) => sum + event.credits, 0);
  const totalNetPaidFils = db.payrollRuns
    .filter((run) => run.status === "paid")
    .reduce((sum, run) => sum + run.totals.netFils, 0);

  return {
    org: db.org,
    orgDid: modeInfo.orgDid || db.orgDid,
    agentDid: modeInfo.agentDid || db.agentDid,
    mode: modeInfo.mode,
    modeLabel:
      modeInfo.mode === "live"
        ? `Live T3 (${modeInfo.env}) · metered credits`
        : "Mock enclave · simulated credits",
    employees,
    payrollRuns: db.payrollRuns,
    offCycle: db.offCycle,
    audit: db.audit,
    delegations: db.delegations,
    hosts: ALLOWLISTED_HOSTS,
    contracts: CONTRACTS,
    chat: db.chat,
    sanitizedContext: await buildSanitizedContext(db, llmEnabled, modeInfo.mode),
    stats: {
      dids: 2 + db.employees.length,
      employees: db.employees.length,
      payrollRuns: db.payrollRuns.length,
      payments: db.offCycle.length,
      creditsUsed,
      totalNetPaidFils,
      auditEvents: db.audit.length,
      activeScopes: db.delegations.filter((d) => d.status === "active").length,
      llmEnabled,
    },
    demoData: true,
  };
}
