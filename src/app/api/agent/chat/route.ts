import { handleChat } from "@/lib/agent";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as Record<string, unknown>;
    const message = typeof body.message === "string" ? body.message.trim() : "";
    if (!message || message.length > 1000) {
      return Response.json(
        { error: "message must be a non-empty string of at most 1000 characters" },
        { status: 400 },
      );
    }
    const result = await handleChat(message);
    return Response.json({ state: result.state, message: result.message });
  } catch (error) {
    const detail = error instanceof Error ? error.message : "Unknown error";
    return Response.json({ error: detail }, { status: 500 });
  }
}
