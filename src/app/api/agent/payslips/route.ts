import { sendPayslips } from "@/lib/agent";

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    if (typeof body.runId !== "string" || !body.runId) {
      return Response.json({ error: "runId is required" }, { status: 400 });
    }
    const result = await sendPayslips(body.runId);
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
