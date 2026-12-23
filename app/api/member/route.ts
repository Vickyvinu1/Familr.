import { mayAsk } from "@/lib/ai/allowance";
import { aiMode, createAsk } from "@/lib/ai/openai";
import { createMember, parseMemberRequest } from "@/lib/ai/member";

export async function POST(request: Request) {
  if (aiMode() === "off") return Response.json({ error: "not_configured" }, { status: 503 });
  const body = parseMemberRequest(await request.json().catch(() => null));
  if (!body) return Response.json({ error: "invalid_request" }, { status: 400 });
  if (!(await mayAsk(request).catch(() => false))) return Response.json({ error: "not_allowed" }, { status: 403 });
  const answer = await createMember(createAsk())(body);
  return answer ? Response.json(answer) : Response.json({ error: "unavailable" }, { status: 502 });
}
