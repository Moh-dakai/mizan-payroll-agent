import type { SanitizedContext } from "./types";

export function llmEnabled(): boolean {
  return Boolean(process.env.LLM_API_KEY);
}

interface OpenAiChoice {
  message?: { content?: string };
}
interface OpenAiResponse {
  choices?: OpenAiChoice[];
}

const SYSTEM_PROMPT =
  "You are Mizan, a confidential payroll and HR agent for a UAE SME. " +
  "You only see a sanitized context: directory metadata, aggregate totals, audit summaries and placeholder keys. " +
  "Never claim to know salaries, IBANs, Emirates IDs, visa dates, emails or contract values, and never ask for them in chat. " +
  "If asked for sensitive values, explain they are sealed in the enclave and only placeholders are visible. " +
  "Direct HR to the Team tab's Add employee form to create records (data goes straight to the enclave). " +
  "Keep replies under 120 words. Plain text with **bold** allowed, no markdown headings. No emojis.";

/**
 * Optional general-chat upgrade. Called ONLY for messages the deterministic
 * router does not recognise, and ONLY with sanitized context + recent chat.
 * Returns null when not configured or on any failure, so the router can fall
 * back to deterministic text.
 */
export async function llmReply(
  prompt: string,
  context: SanitizedContext,
  recentChat: Array<{ role: "user" | "agent"; text: string }>,
): Promise<string | null> {
  const apiKey = process.env.LLM_API_KEY;
  if (!apiKey) return null;

  const baseUrl = (process.env.LLM_BASE_URL ?? "https://api.openai.com/v1").replace(/\/+$/, "");
  const model = process.env.LLM_MODEL ?? "gpt-4o-mini";

  try {
    const res = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        temperature: 0.2,
        max_tokens: 220,
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          {
            role: "system",
            content: `Sanitized context (JSON):\n${JSON.stringify(context)}`,
          },
          ...recentChat.map((m) => ({
            role: m.role === "agent" ? ("assistant" as const) : ("user" as const),
            content: m.text,
          })),
          { role: "user", content: prompt },
        ],
      }),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as OpenAiResponse;
    const content = data.choices?.[0]?.message?.content?.trim();
    return content && content.length > 0 ? content : null;
  } catch {
    return null;
  }
}
