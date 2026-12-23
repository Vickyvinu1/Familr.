import { initialState } from "@/lib/demo/catalogue";
import { INVITATIONS, PERSONAS, type Wave } from "@/lib/demo/personas";
import { amountOf, formatRupees } from "./fit";
import type { Invitation, PracticeCommand } from "./practice-types";
import { attendedPlans, connections, findPlan, isPast } from "./selectors";
import { formatRange, formatShortDate } from "./time";
import type { Command, Person, Plan, Result, State } from "./types";

// Practice: AI members write to the newcomer, so one person can try the whole journey. None of it reaches the live database.

const fail = (message: string): Result => ({ ok: false, error: { message } });
const TYPES: ReadonlySet<Command["type"]> = new Set(["practise", "answer-member", "member-says", "guide", "guide-skip"] as const);
export const isPracticeCommand = (command: Command): command is PracticeCommand => TYPES.has(command.type);
const MAX_SAID = 1000;

export const directKey = (personId: string) => `direct-${personId}`;
const isBlocked = (state: State, id: string) => state.social.blocked.some((person) => person.id === id);

/** AI members the newcomer said yes to, and hasn’t met yet */
export function acceptedMembers(state: State): Person[] {
  const met = new Set(connections(state).map(({ id }) => id));
  const ids = new Set((state.invitations ?? []).filter(({ status }) => status === "accepted").map(({ personId }) => personId));
  return [...ids].flatMap((id) => (met.has(id) || isBlocked(state, id) ? [] : (state.people[id] ?? [])));
}

/** Waiting for an answer, and still worth answering */
export const openInvitations = (state: State): Invitation[] =>
  (state.invitations ?? []).filter(({ status, personId, planId }) => {
    const plan = planId ? findPlan(state, planId) : undefined;
    return status === "new" && !isBlocked(state, personId) && !(plan && isPast(state, plan));
  });

const said = (state: State, key: string, person: Person, body: string): State => {
  const thread = state.social.messages[key] ?? [];
  const message = { id: `${key}-${thread.length + 1}`, authorId: person.id, author: person.name, body, at: state.today };
  return {
    ...state,
    social: { ...state.social, messages: { ...state.social.messages, [key]: [...thread, message] }, unread: { ...state.social.unread, [key]: (state.social.unread[key] ?? 0) + 1 } },
  };
};

export function practiceTransition(state: State, command: PracticeCommand): Result {
  const guide = state.guide ?? { on: false, skipped: [] };
  switch (command.type) {
    case "guide":
      return { ok: true, state: { ...state, guide: { ...guide, on: command.on } } };
    case "guide-skip":
      return { ok: true, state: { ...state, guide: { ...guide, skipped: [...new Set([...guide.skipped, command.step])] } } };
    case "practise": {
      const persona = PERSONAS[command.persona];
      if (!persona) return fail("Choose who to practise as.");
      return { ok: true, state: { ...initialState(), practice: command.persona, member: { name: persona.name }, preferences: persona.preferences, guide: { on: true, skipped: [] } } };
    }
    case "answer-member": {
      const invitation = openInvitations(state).find(({ id }) => id === command.id);
      const person = invitation && state.people[invitation.personId];
      if (!invitation || !person) return fail("This invitation has gone.");
      const status = command.accept ? "accepted" as const : "declined" as const;
      const next = { ...state, invitations: state.invitations!.map((each) => (each === invitation ? { ...each, status } : each)) };
      const key = directKey(person.id);
      if (!command.accept || state.social.messages[key]?.length) return { ok: true, state: next };
      return { ok: true, state: said(next, key, person, invitation.note) };
    }
    case "member-says": {
      const person = state.people[command.personId];
      const body = command.body.trim();
      if (!state.practice || !person || isBlocked(state, person.id)) return fail("This conversation isn’t open to you.");
      if (!body || body.length > MAX_SAID) return fail("Write something first.");
      return { ok: true, state: said(state, command.key, person, body) };
    }
  }
}

/** What the AI members send next. Each invitation comes once, and nobody who was blocked writes again. */
export function arrive(state: State): State {
  if (!state.practice) return state;
  const have = state.invitations ?? [];
  const due: Record<Wave, boolean> = { start: true, answered: have.some(({ status }) => status !== "new"), "week-two": attendedPlans(state).length > 0 };
  const added = INVITATIONS[state.practice].flatMap(({ wave, ...script }, index): Invitation[] => {
    const id = `invite-${index + 1}`;
    const plan = script.planId ? findPlan(state, script.planId) : undefined;
    if (!due[wave] || have.some((each) => each.id === id) || isBlocked(state, script.personId) || (plan && isPast(state, plan))) return [];
    return [{ ...script, id, at: state.today, status: "new" }];
  });
  return added.length ? { ...state, invitations: [...added, ...have] } : state;
}

/** The AI member who answers in a conversation */
export function responder(state: State, key: string): Person | null {
  if (!state.practice) return null;
  const open = (id?: string) => (id && id !== "you" && !isBlocked(state, id) ? (state.people[id] ?? null) : null);
  if (key.startsWith("direct-")) return open(key.slice("direct-".length));
  if (key.startsWith("buddy-")) return open(state.social.requests.find(({ id }) => `buddy-${id}` === key)?.person?.id);
  if (key.startsWith("circle-")) return state.social.circles.find(({ id }) => `circle-${id}` === key)?.members.filter(({ status }) => status === "joined").map(({ id }) => open(id)).find(Boolean) ?? null;
  const plan = findPlan(state, key.slice("plan-".length));
  return plan ? [plan.hostId, ...plan.attendeeIds].map(open).find(Boolean) ?? null : null;
}

/** The plan a conversation is about, if there is one */
export function planFor(state: State, key: string, personId: string): Plan | null {
  if (key.startsWith("plan-")) return findPlan(state, key.slice("plan-".length)) ?? null;
  const invited = (state.invitations ?? []).find((each) => each.personId === personId && each.planId && !isPast(state, findPlan(state, each.planId)!));
  return invited ? (findPlan(state, invited.planId!) ?? null) : null;
}

const DEFAULTS = [
  "Good to know. What are you hoping to find here first?",
  "That makes sense. Is there anything you’d like to know before you come along?",
  "Sounds good. No pressure either way, just say when you’ve decided.",
];

/** Used while the AI is off or busy. It answers from the plan’s own details. */
export function readyReply(state: State, key: string, person: Person, text: string): string {
  const plan = planFor(state, key, person.id);
  const stage = plan?.stages[0];
  if (/\b(real|human|person|bot|robot|ai)\b/i.test(text) && /\b(you|this)\b/i.test(text)) return "I’m an AI member, here so you can practise. No real person is reading this.";
  if (/nervous|shy|anxious|awkward|don.t know anyone|on my own|alone/i.test(text)) return "Lots of people come alone the first time. You can leave whenever you like, and nobody will ask why.";
  // One message can ask several things
  const facts = !stage ? [] : [
    /bring|wear|shoes|racket|need/i.test(text) ? plan.bring : "",
    /when|what time|which day|what day/i.test(text) ? `${formatShortDate(stage.date)}, ${formatRange(stage.start, stage.end)}.` : "",
    /where|find you|address|which gate/i.test(text) ? `${stage.venue}.${plan.details?.landmark ? ` Look for this spot: ${plan.details.landmark.charAt(0).toLowerCase()}${plan.details.landmark.slice(1)}.` : ""}` : "",
    /how much|cost|price|pay|₹|expensive/i.test(text) ? (stage.cost.kind === "free" ? "It’s free." : `It’s about ${formatRupees(amountOf(stage.cost))}. The plan’s page says how you pay.`) : "",
  ].filter(Boolean);
  if (facts.length) return facts.join(" ");
  if (/thank/i.test(text)) return "Any time. See you around.";
  if (stage && /\b(yes|sure|join|i.m in|coming|count me|see you)\b/i.test(text)) return "Lovely. Open the plan and confirm your place there, because saying it here doesn’t book anything.";
  const mine = (state.social.messages[key] ?? []).filter(({ authorId }) => authorId === "you").length;
  return DEFAULTS[mine % DEFAULTS.length]!;
}
