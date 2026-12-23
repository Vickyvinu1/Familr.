import { createCompanion, parseCompanionRequest } from "@/lib/ai/companion";
import { createAsk, geminiMode } from "@/lib/ai/gemini";

/** Members only, and the database counts how often each one asks. */
async function mayAsk(request: Request): Promise<boolean> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  const authorization = request.headers.get("authorization");
  if (!url || !key || !authorization) return false;
  const response = await fetch(`${url}/rest/v1/rpc/use_companion`, { method: "POST", headers: { apikey: key, authorization, "Content-Type": "application/json" }, body: "{}" });
  return response.ok;
}

export async function POST(request: Request) {
  if (geminiMode() === "off") return Response.json({ error: "not_configured" }, { status: 503 });
  const body = parseCompanionRequest(await request.json().catch(() => null));
  if (!body) return Response.json({ error: "invalid_request" }, { status: 400 });
  if (!(await mayAsk(request).catch(() => false))) return Response.json({ error: "not_allowed" }, { status: 403 });
  const advice = await createCompanion(createAsk(process.env.GEMINI_API_KEY!.trim()))(body);
  return advice ? Response.json(advice) : Response.json({ error: "unavailable" }, { status: 502 });
}
