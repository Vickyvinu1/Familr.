import { createAsk, geminiMode } from "@/lib/ai/gemini";
import { createHelper, parseHelpRequest } from "@/lib/ai/help";
import { mayAsk } from "@/lib/ai/members";

export async function POST(request: Request) {
  if (geminiMode() === "off") return Response.json({ error: "not_configured" }, { status: 503 });
  const body = parseHelpRequest(await request.json().catch(() => null));
  if (!body) return Response.json({ error: "invalid_request" }, { status: 400 });
  if (!(await mayAsk(request).catch(() => false))) return Response.json({ error: "not_allowed" }, { status: 403 });
  const help = await createHelper(createAsk(process.env.GEMINI_API_KEY!.trim()))(body);
  if (help === "call") return Response.json({ call: true });
  return help ? Response.json(help) : Response.json({ error: "unavailable" }, { status: 502 });
}
