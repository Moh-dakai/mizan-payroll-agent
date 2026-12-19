import { connection } from "next/server";
import { ALLOWLISTED_HOSTS } from "@/lib/config";
import { loadDb } from "@/lib/store";
import { getT3Mode, t3GetLiveUsage } from "@/lib/t3-live";

export async function GET() {
  await connection();
  try {
    const db = await loadDb();
    const modeInfo = getT3Mode();
    const creditsUsed = db.audit.reduce((sum, event) => sum + event.credits, 0);
    const paidRuns = db.payrollRuns.filter((r) => r.status === "paid");
    const totalNetPaidFils = paidRuns.reduce((sum, r) => sum + r.totals.netFils, 0);
    const last = db.audit[db.audit.length - 1];

    let t3Live = null;
    if (modeInfo.mode === "live") {
      try {
        t3Live = await t3GetLiveUsage();
      } catch {
        t3Live = null;
      }
    }

    const orgDid = t3Live?.orgDid || modeInfo.orgDid || db.orgDid;
    const agentDid = t3Live?.agentDid || modeInfo.agentDid || db.agentDid;
    const didSet = new Set<string>([
      orgDid,
      agentDid,
      ...(t3Live?.tenantDid ? [t3Live.tenantDid] : []),
      ...db.employees.map((e) => e.did),
    ]);

    return Response.json({
      orgName: db.org.name,
      mode: modeInfo.mode,
      t3Env: modeInfo.env,
      // The workspace org is always the fictional Nakhla Foods demo, in mock and live mode.
      demoData: true,
      dataSource: "synthetic-demo-org",
      dids: Array.from(didSet),
      orgs: 1,
      employees: db.employees.length,
      payrollRunsPaid: paidRuns.length,
      payrollRunsTotal: db.payrollRuns.length,
      payments: db.offCycle.length,
      auditEvents: db.audit.length,
      creditsUsed,
      totalNetPaidFils,
      activeScopes: db.delegations.filter((d) => d.status === "active").length,
      hosts: ALLOWLISTED_HOSTS.map((h) => h.host),
      contracts: 2,
      lastActivityAt: last?.ts ?? new Date().toISOString(),
      t3Live,
      disclaimer:
        modeInfo.mode === "live"
          ? `Live Terminal 3 (${modeInfo.env}) TEE contract (${modeInfo.contractName}) with real metered T3N credits. Workspace data is the fictional Nakhla Foods demo org (synthetic employees and payroll runs); bank/WPS outbound payouts remain sandboxed and no real money moves. On Vercel the local JSON store is ephemeral, so in-app counters can reset between cold starts; the T3N ledger usage above is the durable live signal.`
          : "Demo workspace — synthetic data, sandbox hosts, simulated credits; live T3 mode not connected.",
    });
  } catch (error) {
    const detail = error instanceof Error ? error.message : "Unknown error";
    return Response.json({ error: detail }, { status: 500 });
  }
}
