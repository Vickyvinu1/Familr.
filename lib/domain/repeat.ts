import { allPlans, byStart, isPast } from "./selectors";
import type { Plan, State } from "./types";

/** The next one with the same name and host, or a copy to host */
export function repeatHref(state: State, plan: Plan): string {
  const next = allPlans(state)
    .filter((each) => each.id !== plan.id && each.title === plan.title && each.hostId === plan.hostId && each.hostId !== "you" && !each.cancelled && !isPast(state, each))
    .filter((each) => !each.stages.some((stage) => ["confirmed", "waitlisted", "offered"].includes(state.stages[stage.id] ?? "")))
    .sort(byStart)[0];
  return next ? `/plans/${next.id}` : `/create?repeat=${plan.id}`;
}
