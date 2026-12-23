import { foodFit, hasFoodChoice, unknownFood } from "./food";
import { CHECK_HOURS, fitsAvailability } from "./opening";
import { allPlans, byStart, isPast, seatsLeft } from "./selectors";
import { addDays, weekdayOf } from "./time";
import { INTERESTS, LOCALITIES, NO_PREFERENCES, type Cost, type Outing, type Plan, type Preferences, type Stage, type State } from "./types";

const SMALL_GROUP = 8;

export type Fit = { suits: string[]; consider: string[] };

const rupees = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });
export const formatRupees = (amount: number) => rupees.format(amount);
export const amountOf = (cost: Cost) => (cost.kind === "free" ? 0 : cost.amount);

export const budgetLimit = (preferences: Preferences) =>
  preferences.budget === "any" ? Infinity : preferences.budget === "free" ? 0 : Number(preferences.budget);

/** What to judge things against: the latest search, or else what someone told us at the start */
export const lookingFor = (state: State): Preferences => state.search ?? state.preferences;

const isPlan = (item: Plan | Outing): item is Plan => "stages" in item;
const firstCost = (item: Plan | Outing) => (isPlan(item) ? item.stages[0].cost : item.cost);

/** Who it suits, in the host’s words. Nothing when the host hasn’t said. */
export const goodForLine = ({ goodFor }: { goodFor: string }) =>
  goodFor ? `Good for: ${goodFor.charAt(0).toLowerCase()}${goodFor.slice(1)}.` : undefined;

const COUNT = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine"];
export const shortCost = (cost: Cost) => (cost.kind === "free" ? "Free" : cost.kind === "venue" ? `about ${formatRupees(cost.amount)}` : formatRupees(cost.amount));

/** The facts that decide it, the same wherever something is suggested: “HSR Layout · ₹150 · two places left” */
export function factLine(state: State, item: Plan | Outing): string {
  const left = isPlan(item) ? seatsLeft(state, item.stages[0]) : 0;
  const room = !isPlan(item) ? "on your own" : left ? `${COUNT[left] ?? left} ${left === 1 ? "place" : "places"} left` : "full, waitlist open";
  return [LOCALITIES[item.locality], shortCost(firstCost(item)), room].join(" · ");
}

export type Found = { plans: Plan[]; outings: Outing[] };
export type Results = Found & {
  /** Fits everything except the group: somewhere to go alone, for someone who asked for company */
  alone: Outing[];
  /** Fits everything we know, but not what someone needs from the food */
  unconfirmed: Array<Plan | Outing>;
  /** Fits everything except the area */
  elsewhere: Found & { alone: Outing[] };
};

const suitsTimes = (plan: Plan, { availability }: Preferences) => {
  const { date, start } = plan.stages[0];
  const weekend = [0, 6].includes(weekdayOf(date));
  return availability === "any" || (availability === "weekends" ? weekend : !weekend && start >= "17:00");
};

/** Every choice is a limit. Whatever misses one is kept apart and says so, never mixed in. */
export function search(state: State, preferences: Preferences): Results {
  const { interests, locality, company, food } = preferences;
  const until = addDays(state.today, state.daysAhead);
  const allowed = (item: Plan | Outing) => (!interests.length || interests.includes(item.interest)) && amountOf(firstCost(item)) <= budgetLimit(preferences);
  const here = (item: Plan | Outing) => !locality || item.locality === locality;
  const away = (item: Plan | Outing) => !here(item);
  const sure = (item: Plan | Outing) => foodFit(item, food) === "match";

  const plans = company === "alone" ? [] : allPlans(state)
    .filter((plan) => !plan.cancelled && !isPast(state, plan) && (plan.hostId === "you" || plan.stages[0].date < until))
    .filter((plan) => allowed(plan) && suitsTimes(plan, preferences) && (company !== "small" || plan.stages[0].capacity <= SMALL_GROUP))
    .sort(byStart);
  const outings = state.outings.filter((outing) => allowed(outing) && fitsAvailability(outing, preferences.availability));
  const solo = company === "small" ? [] : outings;
  return {
    plans: plans.filter((plan) => here(plan) && sure(plan)),
    outings: solo.filter((outing) => here(outing) && sure(outing)),
    alone: company === "small" ? outings.filter((outing) => here(outing) && sure(outing)) : [],
    unconfirmed: [...plans, ...solo].filter((item) => here(item) && foodFit(item, food) === "unconfirmed"),
    elsewhere: {
      plans: plans.filter((plan) => away(plan) && sure(plan)),
      outings: solo.filter((outing) => away(outing) && sure(outing)),
      alone: company === "small" ? outings.filter((outing) => away(outing) && sure(outing)) : [],
    },
  };
}

export type Widening = { key: string; label: string; change: Partial<Preferences>; count: number };
/** For an empty search: one limit to lift at a time, only where that finds something. A dietary need is never on the list. */
export function waysToWiden(state: State, preferences: Preferences): Widening[] {
  const { locality, budget, availability, company, food } = preferences;
  const options: Array<Omit<Widening, "count"> | false> = [
    food.mode !== null || food.cuisines.length > 0 ? { key: "cuisine", label: "Any cuisine", change: { food: { ...food, mode: null, cuisines: [] } } } : false,
    food.mode === "home" ? { key: "local", label: "Something local too", change: { food: { ...food, mode: "mix" } } } : false,
    budget !== "any" && { key: "budget", label: "Any budget", change: { budget: "any" } },
    availability !== "any" && { key: "availability", label: "Any time", change: { availability: "any" } },
    company !== "any" && { key: "company", label: company === "alone" ? "With other people too" : "Any group size, or alone", change: { company: "any" } },
    locality !== null && { key: "area", label: "Any area", change: { locality: null } },
  ];
  return options.flatMap((option) => {
    if (!option) return [];
    const { plans, outings } = search(state, { ...preferences, ...option.change });
    return plans.length + outings.length ? [{ ...option, count: plans.length + outings.length }] : [];
  });
}

/** “2 with places left, 1 with a waitlist and 3 to do alone”, so a full plan never passes for an open one */
export function countText(state: State, { plans, outings }: Found): string {
  const full = plans.filter((plan) => seatsLeft(state, plan.stages[0]) === 0 && !["confirmed", "offered"].includes(state.stages[plan.stages[0].id] ?? "")).length;
  const parts = [
    plans.length - full ? `${plans.length - full} with other people` : "",
    full ? `${full} with a waitlist` : "",
    outings.length ? `${outings.length} on your own` : "",
  ].filter(Boolean);
  return new Intl.ListFormat("en-IN").format(parts);
}

/** Reasons use only what the person told us. Everything else is a plain fact about the plan. */
export function explainFit(state: State, preferences: Preferences, item: Plan | Outing): Fit {
  const suits: string[] = [];
  const consider: string[] = [];
  const { interests, locality, company, budget, food } = preferences;
  const place = LOCALITIES[item.locality];

  if (interests.includes(item.interest)) suits.push(`It’s ${INTERESTS[item.interest].toLowerCase()}, which you asked for.`);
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
  } else {
    if (company === "alone") suits.push("You can go alone, whenever it’s open.");
    if (!item.opening?.week) consider.push(`We don’t have its full hours. ${CHECK_HOURS}.`);
  }
  if (item.interest === "food" && hasFoodChoice(food)) {
    const unknown = unknownFood(item, food);
    if (foodFit(item, food) === "match") suits.push("What’s listed about the food fits what you asked for.");
    else consider.push(unknown ? `We don’t know ${unknown}. Ask the venue first.` : "The food isn’t what you asked for.");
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

export type Total = { amount: number; about: boolean; text: string; warning: string | null };
/** What the chosen parts come to, and whether that’s more than someone wanted to spend */
export function runningTotal(stages: Stage[], preferences: Preferences = NO_PREFERENCES): Total {
  const amount = stages.reduce((sum, { cost }) => sum + amountOf(cost), 0);
  const about = stages.some(({ cost }) => cost.kind === "venue");
  const limit = budgetLimit(preferences);
  const over = amount - limit;
  const text = amount ? `${about ? "about " : ""}${formatRupees(amount)}` : "nothing to pay";
  const last = stages.at(-1);
  const without = stages.length > 1 && last && amount - amountOf(last.cost) <= limit ? ` Without ${last.title.toLowerCase()} it’s ${formatRupees(amount - amountOf(last.cost))}.` : "";
  return { amount, about, text, warning: over > 0 ? `That’s ${about ? "about " : ""}${formatRupees(over)} more than ${limit ? `the ${formatRupees(limit)} you set` : "free, which is what you asked for"}.${without}` : null };
}
