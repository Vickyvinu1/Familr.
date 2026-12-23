import { allPlans, byStart, isPast, seatsLeft } from "./selectors";
import { addDays } from "./time";
import { INTERESTS, LOCALITIES, type Cost, type Outing, type Plan, type Preferences, type State } from "./types";

const SMALL_GROUP = 8;

export type Fit = { suits: string[]; consider: string[] };

const rupees = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });
export const formatRupees = (amount: number) => rupees.format(amount);
export const amountOf = (cost: Cost) => (cost.kind === "free" ? 0 : cost.amount);

const budgetLimit = (preferences: Preferences) =>
  preferences.budget === "any" ? Infinity : preferences.budget === "free" ? 0 : Number(preferences.budget);

const isPlan = (item: Plan | Outing): item is Plan => "stages" in item;
const firstCost = (item: Plan | Outing) => (isPlan(item) ? item.stages[0].cost : item.cost);

function withinLimits(preferences: Preferences, item: Plan | Outing): boolean {
  if (preferences.interest && item.interest !== preferences.interest) return false;
  return amountOf(firstCost(item)) <= budgetLimit(preferences);
}

/** Interest, budget and company are limits. Area only changes the order. */
/** Who it suits, in the host’s words. Nothing when the host kept the standard line. */
export const goodForLine = ({ goodFor }: { goodFor: string }) =>
  /^anyone who’d enjoy it/i.test(goodFor) ? undefined : `Good for: ${goodFor.charAt(0).toLowerCase()}${goodFor.slice(1)}.`;

export function search(state: State, preferences: Preferences): { plans: Plan[]; outings: Outing[] } {
  const away = (item: Plan | Outing) =>
    preferences.locality && item.locality !== preferences.locality ? 1 : 0;
  const until = addDays(state.today, state.daysAhead);
  const plans =
    preferences.company === "alone"
      ? []
      : allPlans(state)
          .filter((plan) => !plan.cancelled && !isPast(state, plan) && (plan.hostId === "you" || plan.stages[0].date < until))
          .filter((plan) => withinLimits(preferences, plan))
          .filter((plan) => preferences.company !== "small" || plan.stages[0].capacity <= SMALL_GROUP)
          .sort((a, b) => away(a) - away(b) || byStart(a, b));
  const outings = state.outings.filter((outing) => withinLimits(preferences, outing)).sort((a, b) => away(a) - away(b));
  return { plans, outings };
}

/** Reasons use only what the person told us. Everything else is a plain fact about the plan. */
export function explainFit(state: State, preferences: Preferences, item: Plan | Outing): Fit {
  const suits: string[] = [];
  const consider: string[] = [];
  const { interest, locality, company, budget } = preferences;
  const place = LOCALITIES[item.locality];

  if (interest === item.interest) suits.push(`It’s ${INTERESTS[interest].toLowerCase()}, which you asked for.`);
  if (locality === item.locality) suits.push(`It’s in ${place}, the area you chose.`);
  else if (locality) consider.push(`It’s in ${place}, not ${LOCALITIES[locality]}. Check the travel time first.`);

  if (isPlan(item)) {
    const capacity = item.stages[0].capacity;
    if (company === "small" && capacity <= SMALL_GROUP) suits.push(`Up to ${capacity} people, so it stays small.`);
    if (company === "small" && capacity > SMALL_GROUP) consider.push(`Up to ${capacity} people may come.`);
    if (company === "alone") consider.push("This is a shared plan, and you said you’d like to go alone.");
    for (const stage of item.stages) {
      if (seatsLeft(state, stage) === 0 && !state.stages[stage.id]) {
        consider.push(`${stage.title} is full right now. You can join the waitlist.`);
      }
    }
  } else if (company === "alone") {
    suits.push("You can go alone, whenever you like.");
  }

  const limit = budgetLimit(preferences);
  const amount = amountOf(firstCost(item));
  if (budget !== "any" && amount <= limit) {
    suits.push(amount === 0 ? "It’s free." : `${formatRupees(amount)} is within your budget.`);
  }
  if (amount > limit) consider.push(`${formatRupees(amount)} is over the budget you set.`);
  if (isPlan(item) && amount <= limit) {
    let total = amount;
    for (const stage of item.stages.slice(1)) {
      total += amountOf(stage.cost);
      if (total > limit) consider.push(`Adding ${stage.title.toLowerCase()} takes it over your budget.`);
    }
  }
  return { suits, consider };
}
