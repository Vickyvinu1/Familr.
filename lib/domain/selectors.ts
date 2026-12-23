import type { Outing, Person, Plan, Stage, State } from "./types";

export const allPlans = (state: State): Plan[] => [...state.published, ...state.plans];

export const findPlan = (state: State, id: string): Plan | undefined =>
  allPlans(state).find((plan) => plan.id === id);

export const findOuting = (state: State, id: string): Outing | undefined =>
  state.outings.find((outing) => outing.id === id);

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

export const stageIsPast = (state: State, stage: Stage) => `${stage.date}T${stage.end}` <= `${state.today}T${state.time}`;
export const isPast = (state: State, plan: Plan) => plan.stages.every((stage) => stageIsPast(state, stage));

export const attended = (state: State, plan: Plan) =>
  plan.stages.some((stage) => state.stages[stage.id] === "attended");

export const hostName = (state: State, plan: Plan): string =>
  plan.hostId === "you" ? (state.member?.name ?? "You") : (state.people[plan.hostId]?.name ?? "a member");

/** People met at a plan, host included, each once. */
export const peopleAt = (state: State, plan: Plan): Person[] =>
  [...new Set([plan.hostId, ...plan.attendeeIds])].flatMap((id) => state.people[id] ?? []);

export function connections(state: State): Person[] {
  const ids = new Set(Object.values(state.reconnections).flatMap((entry) => entry.mutualIds));
  const blocked = new Set(state.social.blocked.map((person) => person.id));
  return [...ids].flatMap((id) => (blocked.has(id) ? [] : (state.people[id] ?? [])));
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
