export type AiMode = "off" | "on";

/** Vercel holds the key under this exact name. Without it, “Talk it through” matches words and sends nothing. */
const readKey = (env: Record<string, string | undefined>) => env.OpenAI?.trim() ?? "";
export const aiMode = (env: Record<string, string | undefined> = process.env): AiMode => (readKey(env) ? "on" : "off");

export type Ask = (request: { system: string; turns: Array<{ role: "user" | "model"; text: string }>; schema: object }) => Promise<string | null>;

const MODEL = "gpt-6-luna";
const TRIES = 3;
const BUSY = new Set([500, 502, 503]);
const PAUSE_MS = 700;
const TIMEOUT_MS = 20_000;

type Reply = { status?: string; output?: Array<{ type?: string; content?: Array<{ type?: string; text?: string }> }> };

/** Null when the model stopped early or refused. Throws when it can’t be reached or the limit or credit is used up. */
export const createAsk = (key: string = readKey(process.env), send: typeof fetch = fetch, pauseMs = PAUSE_MS): Ask => async ({ system, turns, schema }) => {
  const request = {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
    signal: AbortSignal.timeout(TIMEOUT_MS),
    body: JSON.stringify({
      model: MODEL,
      instructions: system,
      input: turns.map(({ role, text }) => ({ role: role === "user" ? "user" : "assistant", content: text })),
      text: { format: { type: "json_schema", name: "answer", schema, strict: true } },
      reasoning: { effort: "low" },
      max_output_tokens: 4000,
      // OpenAI would otherwise keep the conversation for 30 days for us to look up
      store: false,
    }),
  };
  let response = await send("https://api.openai.com/v1/responses", request);
  for (let tries = 1; tries < TRIES && BUSY.has(response.status); tries += 1) {
    await new Promise((resolve) => setTimeout(resolve, pauseMs));
    response = await send("https://api.openai.com/v1/responses", request);
  }
  if (!response.ok) throw new Error(`OpenAI answered ${response.status}`);
  const { status, output = [] } = (await response.json()) as Reply;
  const parts = output.filter(({ type }) => type === "message").flatMap(({ content }) => content ?? []);
  if (status !== "completed" || parts.some(({ type }) => type === "refusal")) return null;
  return parts.map(({ type, text }) => (type === "output_text" ? text ?? "" : "")).join("") || null;
};
