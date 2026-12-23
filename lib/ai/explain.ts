import type Anthropic from "@anthropic-ai/sdk";
import { initialState } from "@/lib/demo/catalogue";
import { explainFit } from "@/lib/domain/fit";
import { findOuting, findPlan } from "@/lib/domain/selectors";
import { formatDate, formatRange } from "@/lib/domain/time";
import { AVAILABILITY, BUDGETS, COMPANY, INTERESTS, LOCALITIES, NO_PREFERENCES, type Cost, type Preferences } from "@/lib/domain/types";

export type Explanation = { suits: string; consider: string };
export type ExplainRequest = { planId: string; preferences: Preferences };

type Params = Anthropic.Beta.Messages.MessageCreateParamsNonStreaming;
type Reply = { stop_reason: string | null; content: Array<{ type: string; text?: string }> };
export type CreateMessage = (params: Params) => Promise<Reply>;

const MAX_LENGTH = 320;
const MAX_REMEMBERED = 500;

const SYSTEM = `You help someone new to Bengaluru decide whether one activity suits them, like a local friend who respects their time.

Use only the facts you are given. Do not add places, people, prices, times, travel times or claims about who will be there. If something isn't in the facts, leave it out.
"suits" says why it could suit this person, based on what they chose. If they chose nothing, say who the activity is good for.
"consider" says the most useful thing to weigh up before joining. Be honest when it is not a good match.
Write one or two short, plain sentences for each. Speak to the person as "you". Do not tell them what to decide, promise friendship, mention loneliness, or say whether places are left.`;

const SCHEMA = {
  type: "object",
  properties: { suits: { type: "string" }, consider: { type: "string" } },
  required: ["suits", "consider"],
  additionalProperties: false,
};

const isKey = (options: object, value: unknown) => typeof value === "string" && Object.hasOwn(options, value);

/** Only known plans and fixed choices get through, so no visitor text ever reaches the model. Food and dietary choices never leave the browser. */
export function parseRequest(body: unknown): ExplainRequest | null {
  if (typeof body !== "object" || body === null) return null;
  const { planId, preferences } = body as Record<string, unknown>;
  if (typeof planId !== "string" || !findItem(planId)) return null;
  if (typeof preferences !== "object" || preferences === null) return null;
  const { interests, locality, company, budget, availability } = preferences as Record<string, unknown>;
  const valid =
    Array.isArray(interests) && interests.length <= Object.keys(INTERESTS).length && interests.every((interest) => isKey(INTERESTS, interest)) &&
    (locality === null || isKey(LOCALITIES, locality)) &&
    isKey(COMPANY, company) &&
    isKey(AVAILABILITY, availability) &&
    isKey(BUDGETS, budget);
  return valid ? { planId, preferences: { ...NO_PREFERENCES, interests, locality, company, budget, availability } as Preferences } : null;
}

const findItem = (id: string) => findPlan(initialState(), id) ?? findOuting(initialState(), id);

const describeCost = (cost: Cost) =>
  cost.kind === "free" ? "free" : cost.kind === "price" ? `₹${cost.amount}, set by the creator` : cost.kind === "share" ? `₹${cost.amount} shared cost` : `about ₹${cost.amount}, paid at the venue`;

function factsFor({ planId, preferences }: ExplainRequest): string {
  const item = findItem(planId)!;
  const details =
    "stages" in item
      ? item.stages.map(
          (stage, index) =>
            `${index ? "Optional part" : "Main part"}: ${stage.title}, ${formatDate(stage.date)}, ${formatRange(stage.start, stage.end)}, ${describeCost(stage.cost)}, up to ${stage.capacity} people`,
        )
      : [`On your own, best ${formatRange(item.bestFrom, item.bestTo)}, about ${item.minutes} minutes, ${describeCost(item.cost)}`];
  const rules = explainFit(initialState(), preferences, item);
  return [
    `Activity: ${item.title}. ${item.summary}`,
    `Area: ${LOCALITIES[item.locality]}. Good for: ${item.goodFor}.`,
    ...details,
    `They chose: activity ${preferences.interests.map((interest) => INTERESTS[interest]).join(" or ") || "not chosen"}; area ${preferences.locality ? LOCALITIES[preferences.locality] : "not chosen"}; company ${COMPANY[preferences.company]}; budget ${BUDGETS[preferences.budget]}.`,
    `Checked reasons it fits: ${rules.suits.join(" ") || "none"}`,
  ].join("\n");
}

/** Every number in the text must be in the facts, which catches invented prices, times and sizes. */
export function isGrounded(text: string, facts: string): boolean {
  const known = new Set(facts.match(/\d+/g));
  return (text.match(/\d+/g) ?? []).every((number) => known.has(number));
}

function readReply(reply: Reply, facts: string): Explanation | null {
  if (reply.stop_reason !== "end_turn") return null;
  const text = reply.content.findLast((block) => block.type === "text")?.text;
  if (!text) return null;
  const parsed = JSON.parse(text) as Partial<Record<keyof Explanation, unknown>>;
  const { suits, consider } = parsed;
  if (typeof suits !== "string" || typeof consider !== "string") return null;
  const usable = [suits, consider].every((part) => part.trim() && part.length <= MAX_LENGTH && isGrounded(part, facts));
  return usable ? { suits: suits.trim(), consider: consider.trim() } : null;
}

/** Returns null whenever there is no trustworthy answer. The page keeps its rule-based notes. */
export function createExplainer(create: CreateMessage) {
  const remembered = new Map<string, Explanation>();
  return async (request: ExplainRequest): Promise<Explanation | null> => {
    const facts = factsFor(request);
    const known = remembered.get(facts);
    if (known) return known;
    try {
      const reply = await create({
        model: "claude-opus-5-6",
        max_tokens: 4000,
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        output_config: { effort: "low", format: { type: "json_schema", schema: SCHEMA } },
        system: SYSTEM,
        messages: [{ role: "user", content: facts }],
      });
      const explanation = readReply(reply, facts);
      if (!explanation) return null;
      if (remembered.size >= MAX_REMEMBERED) remembered.delete(remembered.keys().next().value!);
      remembered.set(facts, explanation);
      return explanation;
    } catch (error) {
      console.error("Explanation unavailable:", error instanceof Error ? error.name : "unknown error");
      return null;
    }
  };
}
