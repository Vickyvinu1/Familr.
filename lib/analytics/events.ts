import { INTERESTS, type Command, type Interest, type State } from "@/lib/domain/types";

/** Each event, and the only things it may say. No names, words, places, people or tastes. */
export const EVENTS = {
  onboarding_completed: ["surface", "category"],
  onboarding_skipped: ["surface"],
  search_completed: ["surface", "category", "results"],
  no_exact_match: ["surface", "category"],
  alternative_opened: ["surface", "category"],
  detail_viewed: ["surface", "category", "plan"],
  join_started: ["surface", "category", "plan"],
  auth_completed: ["surface"],
  join_confirmed: ["category", "plan"],
  waitlist_joined: ["category", "plan"],
  offer_accepted: ["category", "plan"],
  plan_cancelled: ["category", "plan"],
  attendance_confirmed: ["category", "plan"],
  solo_visit_logged: ["category"],
  repeat_plan_created: ["category"],
  demand_registered: ["category"],
  buddy_requested: [],
  feedback_completed: [],
} as const satisfies Record<string, ReadonlyArray<"surface" | "category" | "results" | "plan">>;
export type EventName = keyof typeof EVENTS;

/** What someone did on the way. What came of it is read from the records themselves, so it can’t be counted twice. */
export const INTERACTIONS: ReadonlySet<EventName> = new Set([
  "onboarding_completed", "onboarding_skipped", "search_completed", "no_exact_match", "alternative_opened", "detail_viewed", "join_started", "auth_completed",
] as const);

export type Details = {
  surface?: "welcome" | "explore" | "home" | "plan" | "sign-in";
  category?: Interest | "any" | "several";
  results?: "0" | "1-3" | "4-9" | "10+";
  /** Only ever a plan’s own number, never who’s in it */
  plan?: string;
};
export type Mode = "demo" | "live" | "test";
export type Event = { id: string; name: EventName; mode: Mode; at: number } & Details;

export const bucket = (count: number): NonNullable<Details["results"]> => (count === 0 ? "0" : count < 4 ? "1-3" : count < 10 ? "4-9" : "10+");

const VALUES: Record<keyof Details, (value: string) => boolean> = {
  surface: (value) => ["welcome", "explore", "home", "plan", "sign-in"].includes(value),
  category: (value) => value === "any" || value === "several" || Object.hasOwn(INTERESTS, value),
  results: (value) => ["0", "1-3", "4-9", "10+"].includes(value),
  plan: (value) => /^[a-z0-9-]{1,60}$/.test(value),
};
/** Drops anything the event isn’t allowed to say */
export const clean = (name: EventName, details: Details): Details =>
  Object.fromEntries(EVENTS[name].flatMap((key) => { const value = details[key]; return value !== undefined && VALUES[key](value) ? [[key, value]] : []; }));

export type Track = (name: EventName, details?: Details, key?: string) => void;

/** The same thing in one visit counts once, however often a page draws or a request is sent again. */
export function createTracker({ mode, visit, now, send }: { mode: Mode; visit: string; now: () => number; send: (event: Event) => void }): Track {
  const seen = new Set<string>();
  return (name, details = {}, key = "") => {
    const kept = clean(name, details);
    const same = [name, kept.plan ?? "", key].join("|");
    if (seen.has(same)) return;
    seen.add(same);
    send({ id: `${visit}-${seen.size}`, name, mode, at: now(), ...kept });
  };
}

/** What a command that worked led to. Nothing for a command that failed, or that changed nothing. */
export function outcomesOf(command: Command, before: State, after: State): Array<{ name: EventName; details: Details; key: string }> {
  if (before === after) return [];
  const plans = [...after.published, ...after.plans, ...before.published];
  const about = (stageId: string): Details & { plan?: string } => { const plan = plans.find((each) => each.stages.some(({ id }) => id === stageId)); return plan ? { plan: plan.id, category: plan.interest } : {}; };
  const changed = (status: string) => Object.keys(after.stages).filter((id) => after.stages[id] === status && before.stages[id] !== status);
  const each = (name: EventName, ids: string[]) => ids.map((id) => ({ name, details: about(id), key: `${id}-${Object.keys(before.stages).includes(id) ? before.stages[id] : "new"}` }));
  switch (command.type) {
    case "confirm": {
      const now = changed("confirmed");
      return [...each("join_confirmed", now), ...each("offer_accepted", now.filter((id) => before.stages[id] === "offered"))];
    }
    case "join-waitlist": return each("waitlist_joined", changed("waitlisted"));
    case "cancel-place": return each("plan_cancelled", changed("cancelled"));
    case "cancel-plan": return [{ name: "plan_cancelled", details: { plan: command.planId, category: plans.find(({ id }) => id === command.planId)?.interest }, key: command.planId }];
    case "demo-advance": return each("attendance_confirmed", changed("attended"));
    case "log-visit": return [{ name: "solo_visit_logged", details: { category: after.outings.find(({ id }) => id === command.outingId)?.interest }, key: `${command.outingId}-${after.today}` }];
    case "publish": return command.draft.repeats ? [{ name: "repeat_plan_created", details: { category: command.draft.interest }, key: after.published.at(-1)?.id ?? "" }] : [];
    case "register-demand": return [{ name: "demand_registered", details: { category: command.entry.interest }, key: Object.values(command.entry).join("/") }];
    case "buddy-ask": return [{ name: "buddy_requested", details: {}, key: String(after.social.requests.length) }];
    case "feedback": return [{ name: "feedback_completed", details: {}, key: command.planId }];
    default: return [];
  }
}
