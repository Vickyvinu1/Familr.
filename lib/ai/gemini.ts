/** Where the assistant stands. “test” is Google’s free account, where Google may read what is sent. “on” is the paid one. */
export type GeminiMode = "off" | "test" | "on";

/** A key alone doesn’t switch it on, because real members’ words mustn’t go to the free account. */
export function geminiMode(env: Record<string, string | undefined> = process.env): GeminiMode {
  const mode = env.GEMINI_MODE;
  return env.GEMINI_API_KEY?.trim() && (mode === "test" || mode === "on") ? mode : "off";
}

export type Ask = (request: { system: string; turns: Array<{ role: "user" | "model"; text: string }>; schema: object }) => Promise<string | null>;

const MODEL = "gemini-3.5-flash-lite";
const TIMEOUT_MS = 20_000;
const BLOCKED = ["HARASSMENT", "HATE_SPEECH", "SEXUALLY_EXPLICIT", "DANGEROUS_CONTENT"].map((name) => ({ category: `HARM_CATEGORY_${name}`, threshold: "BLOCK_MEDIUM_AND_ABOVE" }));

type Reply = { candidates?: Array<{ finishReason?: string; content?: { parts?: Array<{ text?: string; thought?: boolean }> } }> };

/** Null when Gemini stopped early or refused. Throws when it can’t be reached or the limit or credit is used up. */
export const createAsk = (key: string, send: typeof fetch = fetch): Ask => async ({ system, turns, schema }) => {
  const response = await send(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": key },
    signal: AbortSignal.timeout(TIMEOUT_MS),
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: system }] },
      contents: turns.map(({ role, text }) => ({ role, parts: [{ text }] })),
      safetySettings: BLOCKED,
      generationConfig: { responseMimeType: "application/json", responseJsonSchema: schema, maxOutputTokens: 4000, thinkingConfig: { thinkingLevel: "LOW" } },
    }),
  });
  if (!response.ok) throw new Error(`Gemini answered ${response.status}`);
  const [candidate] = ((await response.json()) as Reply).candidates ?? [];
  if (candidate?.finishReason !== "STOP") return null;
  return candidate.content?.parts?.filter(({ thought }) => !thought).map(({ text }) => text ?? "").join("") || null;
};
