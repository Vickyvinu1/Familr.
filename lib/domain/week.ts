import { explainFit, goodForLine, search } from "./fit";
import { canGo } from "./opening";
import { repeatHref } from "./repeat";
import { attendedPlans, findOuting, isPast, seatsLeft, upcomingPlans } from "./selectors";
import { CHALLENGES } from "./social-types";
import { addDays } from "./time";
import { INTERESTS, type Outing, type Plan, type State } from "./types";

export type WeekItem = { date: string; plan?: Plan; outing?: Outing };
export type Suggestion = ({ plan: Plan; outing?: undefined } | { outing: Outing; plan?: undefined }) & { date: string; reason: string };

const DAYS = 7;
const QUIET_DAYS = 21;
const weekday = (day: string) => new Date(`${day}T00:00:00Z`).getUTCDay();

/** What the member has already said yes to, or means to do alone, in the next seven days */
export function thisWeek(state: State): WeekItem[] {
  const until = addDays(state.today, DAYS);
  return [
    ...upcomingPlans(state).filter((plan) => !plan.cancelled).map((plan) => ({ date: plan.stages[0].date, plan })),
    ...state.social.intentions.flatMap(({ outingId, date }) => { const outing = findOuting(state, outingId); return outing ? [{ date, outing }] : []; }),
  ].filter(({ date }) => date >= state.today && date < until).sort((a, b) => a.date.localeCompare(b.date));
}

/** Weekends first, and never a day that already has something on it */
function freeDays(state: State): string[] {
  const busy = new Set(thisWeek(state).map(({ date }) => date));
  const days = Array.from({ length: DAYS }, (_, index) => addDays(state.today, index)).filter((day) => !busy.has(day));
  const weekend = (day: string) => [0, 6].includes(weekday(day));
  return [...days.filter(weekend), ...days.filter((day) => !weekend(day))];
}

/** Up to three ideas: somewhere to go back to, something with people, something new alone. The member decides. */
export function suggestWeek(state: State): Suggestion[] {
  if (!state.social.settings.suggestions) return [];
  const days = freeDays(state);
  const planned = new Set(state.social.intentions.map(({ outingId }) => outingId));
  const until = addDays(state.today, DAYS);
  const { plans, outings, alone } = search(state, state.preferences);
  const ideas: Suggestion[] = [];
  const openDay = (outing: Outing) => days.find((day) => canGo(outing, day, state));
  const take = (day: string) => days.splice(days.indexOf(day), 1);

  const again = Object.entries(state.visits).filter(([id]) => !planned.has(id)).sort((a, b) => b[1].length - a[1].length)[0];
  const familiar = again && findOuting(state, again[0]);
  const familiarDay = familiar && openDay(familiar);
  if (familiar && familiarDay) {
    take(familiarDay);
    const times = again[1].length;
    ideas.push({ outing: familiar, date: familiarDay, reason: times === 1 ? "You’ve been once. The second time is when a place starts to feel familiar." : times === 2 ? "You’ve been twice." : `You’ve been ${times} times.` });
  }
  const plan = plans.find((each) =>
    each.hostId !== "you" && days.includes(each.stages[0].date) && each.stages[0].date < until && !isPast(state, each)
    && seatsLeft(state, each.stages[0]) > 0 && !each.stages.some((stage) => state.stages[stage.id]));
  if (plan) {
    take(plan.stages[0].date);
    ideas.push({ plan, date: plan.stages[0].date, reason: explainFit(state, state.preferences, plan).suits[0] ?? goodForLine(plan) ?? `${INTERESTS[plan.interest]}, which you enjoy.` });
  }
  const outing = [...outings, ...alone].find((each) => !state.visits[each.id] && !planned.has(each.id) && openDay(each));
  if (outing) ideas.push({ outing, date: openDay(outing)!, reason: explainFit(state, state.preferences, outing).suits[0] ?? "Nothing to book and nobody to meet." });
  return ideas;
}

/** After a few quiet weeks: the last thing the member enjoyed. Null while they’re active or new. */
export function quietSince(state: State): { title: string; href: string } | null {
  if (!state.social.settings.suggestions || thisWeek(state).length) return null;
  const past = [
    ...attendedPlans(state).map((plan) => ({ date: plan.stages[0].date, title: plan.title, href: repeatHref(state, plan) })),
    ...Object.entries(state.visits).flatMap(([id, dates]) => { const outing = findOuting(state, id); return outing ? [{ date: dates.at(-1)!, title: outing.title, href: `/plans/${id}` }] : []; }),
  ].sort((a, b) => b.date.localeCompare(a.date))[0];
  return past && past.date < addDays(state.today, -QUIET_DAYS) ? past : null;
}

export function challengeProgress(state: State): { done: number; goal: number } | null {
  const { challenge, challengeOn } = state.social.settings;
  if (!challenge || !challengeOn) return null;
  const until = addDays(challengeOn, 30);
  const within = (date: string) => date >= challengeOn && date <= until;
  const done = challenge === "regular"
    ? Math.max(0, ...Object.values(state.visits).map((dates) => dates.filter(within).length))
    : challenge === "together"
      ? attendedPlans(state).filter((plan) => within(plan.stages[0].date)).length
      : state.social.awards.filter(({ kind, on }) => kind === "helped" && within(on)).length;
  const { goal } = CHALLENGES[challenge];
  return { done: Math.min(done, goal), goal };
}
