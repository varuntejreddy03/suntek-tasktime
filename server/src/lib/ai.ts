import { z } from "zod";

const SYSTEM_PROMPT = `You turn a rough to-do note into a clear task.
Return JSON with:
- "title": a specific, actionable title in Title Case, at most 80 characters, starting with a verb.
- "description": one or two sentences saying what to do and what "done" looks like.
Only use details the note states or clearly implies. Do not invent names, dates, tools or numbers.
Write in the same language as the note.`;

const Suggestion = z.object({
  title: z.string().trim().min(1).max(200),
  description: z.string().trim().max(2000),
});

export type TaskSuggestion = z.infer<typeof Suggestion> & { source: "ai" | "fallback" };

const tidy = (input: string) => {
  const t = input.trim().replace(/\s+/g, " ");
  return t.charAt(0).toUpperCase() + t.slice(1, 200);
};

// Calls OpenRouter's OpenAI-compatible endpoint. Any failure (no key, timeout, bad JSON)
// falls back to the tidied input so task creation never depends on the AI being up.
export async function suggestTask(input: string): Promise<TaskSuggestion> {
  const fallback: TaskSuggestion = { title: tidy(input), description: "", source: "fallback" };
  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) return fallback;

  try {
    const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        "X-Title": "Task & Time Tracker",
      },
      body: JSON.stringify({
        model: process.env.OPENROUTER_MODEL || "openrouter/free",
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          { role: "user", content: input },
        ],
        response_format: {
          type: "json_schema",
          json_schema: {
            name: "task",
            strict: true,
            schema: {
              type: "object",
              properties: { title: { type: "string" }, description: { type: "string" } },
              required: ["title", "description"],
              additionalProperties: false,
            },
          },
        },
        reasoning: { enabled: false },
        temperature: 0.3,
        max_tokens: 600,
      }),
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) throw new Error(`OpenRouter responded ${res.status}: ${(await res.text()).slice(0, 200)}`);
    const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
    const parsed = Suggestion.parse(JSON.parse(data.choices?.[0]?.message?.content ?? ""));
    return { ...parsed, source: "ai" };
  } catch (err) {
    console.warn("AI suggestion failed, using fallback:", (err as Error).message);
    return fallback;
  }
}
