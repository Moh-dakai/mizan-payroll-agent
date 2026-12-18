import { connection } from "next/server";
import { buildAppState } from "@/lib/appstate";
import { loadDb } from "@/lib/store";

export async function GET() {
  await connection();
  try {
    const db = await loadDb();
    return Response.json(await buildAppState(db));
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return Response.json({ error: message }, { status: 500 });
  }
}
