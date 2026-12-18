import { connection } from "next/server";
import { loadDb } from "@/lib/store";
import { getT3Mode } from "@/lib/t3-live";

export async function GET() {
  await connection();
  try {
    const db = await loadDb();
    const modeInfo = getT3Mode();
    return Response.json({
      status: "ok",
      app: "mizan",
      mode: modeInfo.mode,
      t3Env: modeInfo.env,
      contract: modeInfo.contractName ?? "tee:payroll_batch@0.1.0",
      map: modeInfo.mapName ?? "z:nakhla-foods-demo:employees",
      seal: "aes-256-gcm",
      employees: db.employees.length,
      auditEvents: db.audit.length,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return Response.json({ status: "error", error: message }, { status: 500 });
  }
}
