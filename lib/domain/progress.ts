import { attendedPlans, connections, findOuting, upcomingPlans } from "./selectors";
import { RULES } from "./social-types";
import { addDays } from "./time";
import { INTERESTS, type Interest, type Outing, type Plan, type StageStatus, type State } from "./types";

// What Home and My Journey show about someone’s own time here. Nothing in this file compares people.

export type Ahead = { key: string; date: string; plan?: Plan; outing?: Outing; status: StageStatus | "alone" | "cancelled" };

/** Everything to look forward to, with others or alone, soonest first */
export function ahead(state: State): Ahead[] {
  const plans = upcomingPlans(state).map((plan): Ahead => {
    const statuses = plan.stages.flatMap((stage) => state.stages[stage.id] ?? []);
    const status = plan.cancelled ? "cancelled" : (["offered", "confirmed", "waitlisted"] as const).find((each) => statuses.includes(each)) ?? "confirmed";
    return { key: plan.id, date: plan.stages[0].date, plan, status };
  });
  const alone = state.social.intentions.flatMap(({ outingId, date }): Ahead[] => {
    const outing = findOuting(state, outingId);
    return outing && date >= state.today ? [{ key: `${outingId}-${date}`, date, outing, status: "alone" }] : [];
  });
  return [...plans, ...alone].sort((a, b) => a.date.localeCompare(b.date));
}

export type Day = { date: string; items: Ahead[] };
export const nextDays = (state: State, count = 14): Day[] => {
  const items = ahead(state).filter(({ status }) => status !== "cancelled");
  return Array.from({ length: count }, (_, index) => {
    const date = addDays(state.today, index);
    return { date, items: items.filter((item) => item.date === date) };
  });
};

/** Shared activities joined, which is what milestones count. Hosting is thanked separately. */
export const joinedCount = (state: State) => attendedPlans(state).filter((plan) => plan.hostId !== "you").length;
export const hostedCount = (state: State) => attendedPlans(state).filter((plan) => plan.hostId === "you").length;
export const milestones = (state: State) => {
  const done = joinedCount(state);
  return { done, next: RULES.milestones.find((goal) => goal > done) ?? null, steps: RULES.milestones.map((goal) => ({ goal, reached: done >= goal })) };
};

export type Mix = { interest: Interest; together: number; alone: number };
/** Times out for each interest, most often first */
export function timesOut(state: State): Mix[] {
  const plans = attendedPlans(state);
  return (Object.keys(INTERESTS) as Interest[]).map((interest) => ({
    interest,
    together: plans.filter((plan) => plan.interest === interest).length,
    alone: Object.entries(state.visits).reduce((total, [id, dates]) => total + (findOuting(state, id)?.interest === interest ? dates.length : 0), 0),
  })).filter(({ together, alone }) => together + alone > 0).sort((a, b) => b.together + b.alone - a.together - a.alone);
}

export type Keepsake = { key: string; plan?: Plan; outing?: Outing; date: string; times: number; fact: string; quote?: { body: string; from: string } };

const ordinal = (n: number) => `${n}${n % 10 === 1 && n % 100 !== 11 ? "st" : n % 10 === 2 && n % 100 !== 12 ? "nd" : n % 10 === 3 && n % 100 !== 13 ? "rd" : "th"}`;

/** Everything someone has been to, latest first, each with the one thing worth remembering about it */
export function keepsakes(state: State): Keepsake[] {
  const plans = attendedPlans(state);
  const joined = plans.filter((plan) => plan.hostId !== "you").reverse();
  const friends = new Set(connections(state).map(({ id }) => id));
  const met = plans.map((plan): Keepsake => {
    const nth = joined.indexOf(plan) + 1;
    const again = state.reconnections[plan.id]?.mutualIds.filter((id) => friends.has(id)).length ?? 0;
    const note = plans.filter(({ title }) => title === plan.title).length === 1
      ? state.social.notes.find(({ kind, planTitle }) => kind === "appreciation" && planTitle === plan.title) : undefined;
    return {
      key: plan.id, plan, date: plan.stages[0].date, times: 1,
      fact: nth === 1 ? "Your first plan with other people"
        : (RULES.milestones as readonly number[]).includes(nth) ? `Your ${ordinal(nth)} plan with other people`
        : plan.hostId === "you" ? "You hosted this"
        : again ? `You and ${again === 1 ? "one person" : `${again} people`} want to meet again` : "You went along",
      ...(note ? { quote: { body: note.body, from: note.from } } : {}),
    };
  });
  const alone = Object.entries(state.visits).flatMap(([id, dates]): Keepsake[] => {
    const outing = findOuting(state, id);
    const last = [...dates].sort().at(-1);
    return outing && last ? [{ key: id, outing, date: last, times: dates.length, fact: dates.length === 1 ? "You went on your own" : `You’ve been ${dates.length === 2 ? "twice" : `${dates.length} times`}` }] : [];
  });
  return [...met, ...alone].sort((a, b) => b.date.localeCompare(a.date));
}
export const totalOutings = (state: State) => keepsakes(state).reduce((total, { times }) => total + times, 0);
