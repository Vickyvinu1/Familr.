import { createCompanion, parseCompanionRequest } from "@/lib/ai/companion";
import { mayAsk } from "@/lib/ai/allowance";
import { aiMode, createAsk } from "@/lib/ai/openai";

export async function POST(request: Request) {
  if (aiMode() === "off") return Response.json({ error: "not_configured" }, { status: 503 });
  const body = parseCompanionRequest(await request.json().catch(() => null));
  if (!body) return Response.json({ error: "invalid_request" }, { status: 400 });
  if (!(await mayAsk(request).catch(() => false))) return Response.json({ error: "not_allowed" }, { status: 403 });
  const advice = await createCompanion(createAsk())(body);
  return advice ? Response.json(advice) : Response.json({ error: "unavailable" }, { status: 502 });
}
