import { buildAppState } from "@/lib/appstate";
import { toggleDelegation } from "@/lib/enclave";
import { loadDb, saveDb } from "@/lib/store";

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    if (typeof body.id !== "string" || !body.id) {
      return Response.json({ error: "id is required" }, { status: 400 });
    }
    const db = await loadDb();
    const result = toggleDelegation(db, body.id);
    if (!result.ok) {
      return Response.json({ error: result.error ?? "Scope not found" }, { status: 404 });
    }
    await saveDb(db);
    return Response.json({ state: await buildAppState(db) });
  } catch (error) {
    const detail = error instanceof Error ? error.message : "Unknown error";
    return Response.json({ error: detail }, { status: 500 });
  }
}
