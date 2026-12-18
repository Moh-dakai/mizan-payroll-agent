import { connection } from "next/server";
import { buildWpsFile } from "@/lib/enclave";
import { loadDb, saveDb } from "@/lib/store";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  await connection();
  try {
    const { id } = await params;
    const db = await loadDb();
    const run = db.payrollRuns.find((r) => r.id === id);
    if (!run) {
      return Response.json({ error: "Payroll run not found" }, { status: 404 });
    }
    if (run.status !== "paid") {
      return Response.json(
        { error: "WPS export is only available for paid payroll runs" },
        { status: 404 },
      );
    }

    const file = await buildWpsFile(db, id);
    if (!file) {
      return Response.json({ error: "Payroll run not found" }, { status: 404 });
    }
    await saveDb(db);

    return new Response(file.content, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${file.filename}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    const detail = error instanceof Error ? error.message : "Unknown error";
    return Response.json({ error: detail }, { status: 500 });
  }
}
