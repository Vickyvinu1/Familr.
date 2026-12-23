import { OUTINGS, PLANS } from "@/lib/demo/catalogue";
import { PEOPLE } from "@/lib/demo/people";
import type { Outing, Person, Plan, Stage, State } from "./types";

const PLAN_BY_ID = new Map(PLANS.map((plan) => [plan.id, plan]));
const OUTING_BY_ID = new Map(OUTINGS.map((outing) => [outing.id, outing]));

export const allPlans = (state: State): Plan[] => [...state.published, ...PLANS];

export const findPlan = (state: State, id: string): Plan | undefined =>
  PLAN_BY_ID.get(id) ?? state.published.find((plan) => plan.id === id);

export const findOuting = (id: string): Outing | undefined => OUTING_BY_ID.get(id);

export function findStage(state: State, stageId: string): { plan: Plan; stage: Stage } | undefined {
  for (const plan of allPlans(state)) {
    const stage = plan.stages.find((candidate) => candidate.id === stageId);
    if (stage) return { plan, stage };
  }
  return undefined;
}

export function seatsLeft(state: State, stage: Stage): number {
  const mine = state.stages[stage.id];
  const holding = mine === "confirmed" || mine === "attended" ? 1 : 0;
  const taken = stage.taken - (state.released[stage.id] ?? 0) + holding;
  return Math.max(0, stage.capacity - taken);
}

export const stageIsPast = (state: State, stage: Stage) => stage.date < state.today;
export const isPast = (state: State, plan: Plan) => plan.stages.every((stage) => stageIsPast(state, stage));

export const attended = (state: State, plan: Plan) =>
  plan.stages.some((stage) => state.stages[stage.id] === "attended");

export const hostName = (state: State, plan: Plan): string =>
  plan.hostId === "you" ? (state.member?.name ?? "You") : (PEOPLE[plan.hostId]?.name ?? "A member");

/** People met at a plan, host included, each once. */
export const peopleAt = (plan: Plan): Person[] =>
  [...new Set([plan.hostId, ...plan.attendeeIds])].flatMap((id) => PEOPLE[id] ?? []);

export function connections(state: State): Person[] {
  const ids = new Set(Object.values(state.reconnections).flatMap((entry) => entry.mutualIds));
  return [...ids].flatMap((id) => PEOPLE[id] ?? []);
}

const byStart = (a: Plan, b: Plan) =>
  `${a.stages[0].date}${a.stages[0].start}`.localeCompare(`${b.stages[0].date}${b.stages[0].start}`);

const withStatus = (state: State, plan: Plan, statuses: string[]) =>
  plan.stages.some((stage) => statuses.includes(state.stages[stage.id] ?? ""));

export const upcomingPlans = (state: State): Plan[] =>
  allPlans(state)
    .filter((plan) => !isPast(state, plan) && withStatus(state, plan, ["waitlisted", "offered", "confirmed"]))
    .sort(byStart);

export const attendedPlans = (state: State): Plan[] =>
  allPlans(state).filter((plan) => attended(state, plan)).sort((a, b) => byStart(b, a));

export { byStart };
