import { DEMO_END } from "@/lib/demo/catalogue";
import { mutualChoices } from "@/lib/demo/people";
import { looksPrivate, tidyDetails } from "./details";
import { attended, findOuting, findPlan, findStage, peopleAt, seatsLeft, stageIsPast } from "./selectors";
import { amountOf } from "./fit";
import { isPlaceCommand, placeTransition } from "./places";
import { isTasteCommand, tasteTransition } from "./tastes";
import { advanceSocial, settle, socialTransition } from "./social";
import { arrive, isPracticeCommand, practiceTransition } from "./practice";
import { isTipCommand, tipTransition } from "./tips";
import { addDays, nextWeekday } from "./time";
import type { Command, Plan, PlanDraft, Result, Seen, Stage, StageStatus, State } from "./types";

const fail = (message: string, field?: string): Result => ({ ok: false, error: { message, field } });
const done = (state: State): Result => ({ ok: true, state });

/** Kept on the visitor’s own device, so nobody has to join first */
export const LOCAL_COMMANDS: ReadonlySet<Command["type"]> = new Set(["set-preferences", "set-search", "dismiss", "guide", "guide-skip"] as const);
export const GUEST_COMMANDS: ReadonlySet<Command["type"]> = new Set([...LOCAL_COMMANDS, "register", "practise", "demo-advance", "demo-release-place"] as const);

/** The one place where state changes. A failed command leaves the state untouched. */
export function transition(state: State, command: Command): Result {
  const result = step(state, command);
  // In practice, AI members may have something to say after anything the newcomer does
  return result.ok && result.state.practice ? { ok: true, state: arrive(result.state) } : result;
}

function step(state: State, command: Command): Result {
  if (!state.member && !GUEST_COMMANDS.has(command.type)) {
    return fail("Add your first name to continue.");
  }
  if (isPlaceCommand(command)) return placeTransition(state, command);
  if (isPracticeCommand(command)) return practiceTransition(state, command);
  if (isTipCommand(command)) return tipTransition(state, command);
  if (isTasteCommand(command)) return tasteTransition(state, command);
  switch (command.type) {
    case "register": {
      const name = command.name.trim();
      if (!name || name.length > 40) return fail("Enter a first name of up to 40 characters.", "name");
      if (!command.adult) return fail("familr is for people aged 18 and over.", "adult");
      return done({ ...state, member: { name } });
    }
    case "set-preferences":
      return done({ ...state, preferences: command.preferences, search: null });
    case "set-search":
      return done({ ...state, search: command.preferences });
    case "dismiss":
      return done({ ...state, dismissed: [...new Set([...(state.dismissed ?? []), command.key])].slice(-100) });
    case "toggle-saved": {
      if (!findPlan(state, command.id) && !findOuting(state, command.id)) return fail("We couldn’t find that.");
      const saved = state.saved.includes(command.id)
        ? state.saved.filter((id) => id !== command.id)
        : [...state.saved, command.id];
      return done({ ...state, saved });
    }
    case "join-waitlist": {
      const found = openStage(state, command.stageId);
      if ("ok" in found) return found;
      if (state.stages[command.stageId] === "waitlisted") return done(state);
      if (isHeld(state.stages[command.stageId])) return fail("You already have a place.");
      if (seatsLeft(state, found.stage) > 0) return fail("There are still places left, so you can join now.");
      return done(withStage(state, command.stageId, "waitlisted"));
    }
    case "leave-waitlist": {
      const status = state.stages[command.stageId];
      if (!isWaiting(status)) return done(state);
      const next = withStage(state, command.stageId, undefined);
      if (status === "waitlisted") return done(next);
      // A declined offer goes to the next person waiting, so the place is taken again.
      const released = (state.released[command.stageId] ?? 1) - 1;
      return done({ ...next, released: { ...state.released, [command.stageId]: released } });
    }
    case "confirm":
      return confirm(state, command.stageIds, command.free ?? false, command.seen ?? []);
    case "cancel-place": {
      const found = openStage(state, command.stageId);
      if ("ok" in found) return found;
      if (state.stages[command.stageId] !== "confirmed") return fail("You don’t have a place to cancel.");
      const freeStages = state.social.freeStages.filter((id) => id !== command.stageId);
      return done(withStage({ ...state, social: { ...state.social, freeStages } }, command.stageId, "cancelled"));
    }
    case "register-demand": {
      const { interest, locality, slot } = command.entry;
      const exists = state.demand.some(
        (entry) => entry.interest === interest && entry.locality === locality && entry.slot === slot,
      );
      return done(exists ? state : { ...state, demand: [...state.demand, command.entry] });
    }
    case "publish":
      return publish(state, command.draft);
    case "cancel-plan": {
      const plan = state.published.find((candidate) => candidate.id === command.planId);
      if (!plan) return fail("You can only cancel your own plans.");
      if (plan.stages.some((stage) => stageIsPast(state, stage))) return fail("This plan has already started.");
      const own = new Set(plan.stages.map((stage) => stage.id));
      return done({
        ...state,
        published: state.published.filter((candidate) => candidate !== plan),
        saved: state.saved.filter((id) => id !== plan.id),
        stages: Object.fromEntries(Object.entries(state.stages).filter(([id]) => !own.has(id))),
      });
    }
    case "reconnect":
    case "skip-reconnect": {
      const plan = findPlan(state, command.planId);
      if (!plan || !attended(state, plan)) return fail("Only people who took part can answer this.");
      if (state.reconnections[plan.id]) return fail("You’ve already answered for this plan.");
      if (command.type === "skip-reconnect") return done(withReconnection(state, plan.id, [], true));
      const present = new Set(peopleAt(state, plan).map((person) => person.id));
      if (command.personIds.length === 0) return fail("Choose someone, or skip.");
      if (command.personIds.some((id) => !present.has(id))) return fail("Choose from people who took part.");
      // An AI member whose invitation was accepted would like to meet again too
      const invited = (state.invitations ?? []).filter(({ status }) => status === "accepted").map(({ personId }) => personId);
      const mutual = command.personIds.filter((id) => invited.includes(id) || mutualChoices([id]).length > 0);
      return done(withReconnection(state, plan.id, mutual, false));
    }
    case "log-visit": {
      if (!findOuting(state, command.outingId)) return fail("We couldn’t find that.");
      const visits = state.visits[command.outingId] ?? [];
      if (visits.includes(state.today)) return done(state);
      return done(settle({ ...state, visits: { ...state.visits, [command.outingId]: [...visits, state.today] } }));
    }
    case "demo-release-place": {
      if (state.stages[command.stageId] !== "waitlisted") return fail("Join a waitlist first.");
      const released = (state.released[command.stageId] ?? 0) + 1;
      return done({
        ...withStage(state, command.stageId, "offered"),
        released: { ...state.released, [command.stageId]: released },
      });
    }
    case "demo-advance":
      return advance(state);
    default:
      return socialTransition(state, command);
  }
}

const isHeld = (status?: StageStatus) => status === "confirmed" || status === "attended";
const isWaiting = (status?: StageStatus) => status === "waitlisted" || status === "offered";

function openStage(state: State, stageId: string): { plan: Plan; stage: Stage } | Extract<Result, { ok: false }> {
  const found = findStage(state, stageId);
  if (!found) return { ok: false, error: { message: "We couldn’t find that plan." } };
  if (stageIsPast(state, found.stage)) return { ok: false, error: { message: "This one is over." } };
  return found;
}

function withStage(state: State, stageId: string, status: StageStatus | undefined): State {
  const { [stageId]: _previous, ...rest } = state.stages;
  return { ...state, stages: status ? { ...rest, [stageId]: status } : rest };
}

const withReconnection = (state: State, planId: string, mutualIds: string[], skipped: boolean): State => ({
  ...state,
  reconnections: { ...state.reconnections, [planId]: { mutualIds, skipped } },
});

/** A yes was to a time and a cost. If either is different now, it has to be asked again. */
export function changedSince(state: State, seen: Seen[]): Stage | undefined {
  for (const { stageId, date, start, cost } of seen) {
    const stage = findStage(state, stageId)?.stage;
    if (stage && (stage.date !== date || stage.start !== start || stage.cost.kind !== cost.kind || amountOf(stage.cost) !== amountOf(cost))) return stage;
  }
  return undefined;
}

function confirm(state: State, stageIds: string[], free: boolean, seen: Seen[]): Result {
  if (stageIds.length === 0) return fail("Choose at least one part to join.");
  const changed = changedSince(state, seen);
  if (changed) return fail(`The time or cost of ${changed.title.toLowerCase()} has changed, so nothing was booked. Check it, then join again.`);
  let next = state;
  for (const id of stageIds) {
    if (isHeld(state.stages[id])) continue;
    const found = openStage(state, id);
    if ("ok" in found) return found;
    if (seatsLeft(state, found.stage) === 0) {
      return fail(`${found.stage.title} is full, so nothing was booked. You can join its waitlist.`);
    }
    if (free) {
      if (!found.plan.freePlaces) return fail("The free places are taken.");
      next = { ...next, social: { ...next.social, freeStages: [...next.social.freeStages, id] } };
    }
    next = withStage(next, id, "confirmed");
  }
  return done(next);
}

function advance(state: State): Result {
  if (state.today >= DEMO_END) return fail("This is the end of the demo. Start over to try another path.");
  // Fictional people join the visitor’s plans while time passes
  const next = advanceSocial(state, { ...state, today: nextWeekday(state.today, 1) });
  const stages: State["stages"] = {};
  for (const [id, status] of Object.entries(state.stages)) {
    const found = findStage(state, id);
    if (!found || !stageIsPast(next, found.stage) || status === "attended") stages[id] = status;
    else if (status === "confirmed") stages[id] = "attended";
  }
  return done(settle({ ...next, stages }));
}

function draftProblem(state: State, draft: PlanDraft): Result | null {
  if (!draft.title.trim() || draft.title.length > 80) return fail("Give the plan a title of up to 80 characters.", "title");
  if (looksPrivate(draft.details?.landmark ?? "")) return fail("Choose a public landmark. Everyone can read this, so never a home address.", "landmark");
  const paid = draft.format === "paid";
  if (paid && state.social.creator?.status !== "approved") return fail("Paid experiences need a verified creator.", "format");
  if (paid && !state.social.paidOpen) return fail("Paid experiences aren’t open yet. We’ll let creators know.", "format");
  if (!Number.isInteger(draft.freePlaces ?? 0) || (draft.freePlaces ?? 0) < 0 || (draft.freePlaces ?? 0) > 5) return fail("Choose between 0 and 5 free places.", "freePlaces");
  for (const [index, stage] of draft.stages.entries()) {
    const at = (name: string) => `stages.${index}.${name}`;
    if (!stage.title.trim()) return fail("Name this part.", at("title"));
    if (!stage.date) return fail("Choose a date.", at("date"));
    if (stage.date < state.today) return fail("Choose today or a later date.", at("date"));
    if (stage.date > addDays(state.today, 28)) return fail("Choose a date in the next four weeks.", at("date"));
    if (!stage.start) return fail("Add a start time.", at("start"));
    if (!stage.end || stage.end <= stage.start) return fail("Choose an end time after the start.", at("end"));
    const previous = draft.stages[index - 1];
    if (previous && `${stage.date}${stage.start}` < `${previous.date}${previous.end}`) {
      return fail("Start this after the first part ends.", at("start"));
    }
    if (!stage.venue.trim()) return fail("Say where to meet.", at("venue"));
    if (looksPrivate(stage.venue)) return fail("Choose a public place. Everyone can read this, so never a home address.", at("venue"));
    if (!Number.isInteger(stage.capacity) || stage.capacity < 2 || stage.capacity > 20) {
      return fail("Choose between 2 and 20 people, including you.", at("capacity"));
    }
    if (paid !== (stage.cost.kind === "price")) return fail("Only a paid experience has a price. Members can share actual costs.", at("cost"));
    if (stage.cost.kind !== "free") {
      const { amount } = stage.cost;
      const most = paid ? 5000 : 2000;
      if (!Number.isInteger(amount) || amount < 1 || amount > most) {
        return fail(`Enter a whole amount from ₹1 to ₹${paid ? "5,000" : "2,000"}.`, at("cost"));
      }
    }
  }
  return null;
}

function publish(state: State, draft: PlanDraft): Result {
  const problem = draftProblem(state, draft);
  if (problem) return problem;
  let result = publishOnce(state, draft);
  for (let week = 1; result.ok && week < (draft.weeks ?? 1); week++) {
    const [head, ...rest] = draft.stages.map((stage) => ({ ...stage, date: addDays(stage.date, week * 7) }));
    result = publishOnce(result.state, { ...draft, stages: [head!, ...rest] });
  }
  return result;
}

function publishOnce(state: State, draft: PlanDraft): Result {
  const first = draft.stages[0];
  const title = draft.title.trim();
  const duplicate = state.published.some(
    (plan) => plan.title === title && plan.stages[0].date === first.date && plan.stages[0].start === first.start,
  );
  if (duplicate) return fail("You’ve already published this plan.");

  const used = state.published.map((plan) => Number(plan.id.split("-")[1]));
  const id = `yours-${Math.max(0, ...used) + 1}`;
  const [head, ...rest] = draft.stages.map((stage, index): Stage => ({
    ...stage,
    id: `${id}-part-${index + 1}`,
    title: stage.title.trim(),
    venue: stage.venue.trim(),
    taken: 0,
  }));
  const details = tidyDetails(draft.details);
  const plan: Plan = {
    id,
    title,
    summary: "You’re hosting this one.",
    interest: draft.interest,
    locality: draft.locality,
    format: draft.format,
    hostId: "you",
    goodFor: "",
    bring: details.bring ?? "",
    details,
    cancellation: "Cancel any time before it starts so someone else can have the place.",
    attendeeIds: [],
    stages: [head!, ...rest],
    ...(draft.circleId ? { circleId: draft.circleId } : {}),
    ...(draft.format === "paid" ? { freePlaces: draft.freePlaces ?? 0 } : {}),
  };
  const stages = { ...state.stages };
  for (const stage of plan.stages) stages[stage.id] = "confirmed";
  return done({ ...state, published: [...state.published, plan], stages });
}
