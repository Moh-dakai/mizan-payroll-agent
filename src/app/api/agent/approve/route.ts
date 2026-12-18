import { approveRun } from "@/lib/agent";

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const runId = typeof body.runId === "string" && body.runId ? body.runId : undefined;
    const result = await approveRun(runId);
    return Response.json({
      ok: result.ok,
      state: result.state,
      message: result.message,
    });
  } catch (error) {
    const detail = error instanceof Error ? error.message : "Unknown error";
    return Response.json({ error: detail }, { status: 500 });
  }
}
