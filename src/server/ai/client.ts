import { z } from "zod";
import { ApiError } from "../http";
import { aiReportSchema, type AiReportContent } from "./schema";
import { SYSTEM_PROMPT } from "./prompt";

const TOOL_NAME = "submit_report";

export function aiConfig() {
  return {
    apiKey: process.env.ANTHROPIC_API_KEY?.trim() || "",
    baseUrl: (process.env.ANTHROPIC_BASE_URL?.trim() || "https://api.anthropic.com").replace(/\/$/, ""),
    model: process.env.AI_MODEL?.trim() || "claude-sonnet-5-5",
  };
}

export const aiConfigured = () => aiConfig().apiKey.length > 0;

function toolSchema() {
  const { $schema: _ignored, ...schema } = z.toJSONSchema(aiReportSchema) as Record<string, unknown>;
  return schema;
}

async function callOnce(userPrompt: string): Promise<{ content: AiReportContent; model: string }> {
  const { apiKey, baseUrl, model } = aiConfig();
  let res: Response;
  try {
    res = await fetch(`${baseUrl}/v1/messages`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-api-key": apiKey, "anthropic-version": "2023-06-01" },
      body: JSON.stringify({
        model,
        max_tokens: 6000,
        system: SYSTEM_PROMPT,
        messages: [{ role: "user", content: userPrompt }],
        tools: [{ name: TOOL_NAME, description: "Submit the structured product analysis report.", input_schema: toolSchema() }],
        tool_choice: { type: "tool", name: TOOL_NAME },
      }),
      signal: AbortSignal.timeout(90_000),
    });
  } catch (e) {
    const timeout = e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError");
    throw new ApiError(504, timeout ? "The AI provider timed out. Try again." : "Could not reach the AI provider.");
  }

  if (!res.ok) {
    let detail = "";
    try { detail = (await res.json())?.error?.message ?? ""; } catch { /* ignore */ }
    if (res.status === 401 || res.status === 403) throw new ApiError(502, "The AI provider rejected the API key. Check ANTHROPIC_API_KEY.");
    if (res.status === 429) throw new ApiError(429, "AI provider rate limit reached. Wait a moment and retry.");
    if (res.status === 404) throw new ApiError(502, `AI model not found (${model}). Check AI_MODEL.`);
    throw new ApiError(502, `AI provider error (${res.status})${detail ? `: ${detail.slice(0, 200)}` : ""}`);
  }

  const body = (await res.json()) as { content?: { type: string; name?: string; input?: unknown }[]; stop_reason?: string; model?: string };
  const block = body.content?.find((b) => b.type === "tool_use" && b.name === TOOL_NAME);
  if (!block) throw new ApiError(502, "The AI did not return a structured report.");
  const parsed = aiReportSchema.safeParse(block.input);
  if (!parsed.success) {
    console.error("[ai] invalid report:", parsed.error.issues.slice(0, 5));
    throw new ApiError(502, "The AI returned a report in an unexpected format. Try again.");
  }
  return { content: parsed.data, model: body.model ?? model };
}

/** One retry for transient failures / malformed output. */
export async function generateReport(userPrompt: string) {
  if (!aiConfigured()) throw new ApiError(503, "AI is not configured. Set ANTHROPIC_API_KEY in the server environment.");
  try {
    return await callOnce(userPrompt);
  } catch (e) {
    if (e instanceof ApiError && (e.status === 502 || e.status === 504) && !/rejected the API key|model not found/.test(e.message)) {
      return await callOnce(userPrompt);
    }
    throw e;
  }
}
