import Anthropic from "@anthropic-ai/sdk";
import { createCompanion, parseCompanionRequest } from "@/lib/ai/companion";

const TIMEOUT_MS = 20_000;
let companion: ReturnType<typeof createCompanion> | undefined;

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
  if (!process.env.ANTHROPIC_API_KEY) return Response.json({ error: "not_configured" }, { status: 503 });
  const body = parseCompanionRequest(await request.json().catch(() => null));
  if (!body) return Response.json({ error: "invalid_request" }, { status: 400 });
  if (!(await mayAsk(request).catch(() => false))) return Response.json({ error: "not_allowed" }, { status: 403 });
  if (!companion) {
    const client = new Anthropic({ timeout: TIMEOUT_MS, maxRetries: 0 });
    companion = createCompanion((params) => client.beta.messages.create(params));
  }
  const advice = await companion(body);
  return advice ? Response.json(advice) : Response.json({ error: "unavailable" }, { status: 502 });
}
