import Anthropic from "@anthropic-ai/sdk";
import { createExplainer, parseRequest } from "@/lib/ai/explain";

const TIMEOUT_MS = 20_000;

let explain: ReturnType<typeof createExplainer> | undefined;

function getExplainer() {
  if (!explain) {
    const client = new Anthropic({ timeout: TIMEOUT_MS, maxRetries: 0 });
    explain = createExplainer((params) => client.beta.messages.create(params));
  }
  return explain;
}

export async function POST(request: Request) {
  if (!process.env.ANTHROPIC_API_KEY) return Response.json({ error: "not_configured" }, { status: 503 });
  const body = parseRequest(await request.json().catch(() => null));
  if (!body) return Response.json({ error: "invalid_request" }, { status: 400 });
  const explanation = await getExplainer()(body);
  return explanation ? Response.json(explanation) : Response.json({ error: "unavailable" }, { status: 502 });
}
