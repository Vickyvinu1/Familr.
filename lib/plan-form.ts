import { LEVELS, tidyDetails, type PlanDetails, type VenueStatus } from "@/lib/domain/details";
import type { Cuisine } from "@/lib/domain/food";
import { nextWeekday } from "@/lib/domain/time";
import type { Cost, Interest, Locality, Plan, PlanDraft, Slot, StageDraft } from "@/lib/domain/types";

/** What the form holds: everything typed is text until it is checked. */
export type StageForm = {
  title: string;
  date: string;
  start: string;
  end: string;
  venue: string;
  costKind: Cost["kind"];
  amount: string;
  capacity: string;
  /** Empty until the host says */
  venueStatus: VenueStatus | "";
};
/** What helps a first-timer decide. All of it can stay empty. */
export type DetailsForm = { level: string; bring: string; landmark: string; firstTimers: "" | "yes" | "no"; access: string; cuisine: Cuisine | "" };
export type PlanForm = {
  title: string;
  interest: Interest;
  locality: Locality;
  format: Plan["format"];
  first: StageForm;
  second: StageForm | null;
  /** Empty when anyone can join */
  circleId: string;
  freePlaces: string;
  weeks: string;
  details: DetailsForm;
  repeats: string;
};

const SATURDAY = 6;
const START: Record<Slot, { weekday: number; start: string; end: string }> = {
  "saturday-morning": { weekday: 6, start: "08:00", end: "09:00" },
  "sunday-morning": { weekday: 0, start: "09:00", end: "10:00" },
  "weekday-evening": { weekday: 3, start: "19:00", end: "20:00" },
};
const PART: Record<Interest, string> = { badminton: "Badminton", food: "Meal", walks: "Walk", games: "Games" };

const NO_DETAILS: DetailsForm = { level: "", bring: "", landmark: "", firstTimers: "", access: "", cuisine: "" };
const OPEN = { circleId: "", freePlaces: "1", weeks: "1", details: NO_DETAILS, repeats: "" };

export function blankForm(today: string, interest: Interest = "badminton", locality: Locality = "hsr", slot: Slot = "saturday-morning"): PlanForm {
  const { weekday, start, end } = START[slot];
  return {
    title: "",
    interest,
    locality,
    format: "open-plan",
    first: { title: PART[interest], date: nextWeekday(today, weekday), start, end, venue: "", costKind: "free", amount: "", capacity: "6", venueStatus: "" },
    second: null,
    ...OPEN,
  };
}

export const breakfastAfter = (first: StageForm): StageForm => ({
  title: "Breakfast", date: first.date, start: first.end, end: "", venue: "", costKind: "venue", amount: "150", capacity: first.capacity, venueStatus: "",
});

/** Starts from a past plan and moves it to the same weekday, coming up next. */
export function repeatForm(today: string, plan: Plan): PlanForm {
  const weekday = new Date(`${plan.stages[0].date}T00:00:00Z`).getUTCDay();
  const [first, second] = plan.stages.map((stage): StageForm => ({
    title: stage.title,
    date: nextWeekday(today, weekday),
    start: stage.start,
    end: stage.end,
    venue: stage.venue,
    // A price belongs to its creator, so a repeat by someone else starts from a shared cost
    costKind: stage.cost.kind === "price" ? "share" : stage.cost.kind,
    amount: stage.cost.kind === "free" || stage.cost.kind === "price" ? "" : String(stage.cost.amount),
    capacity: String(stage.capacity),
    // The last booking doesn’t cover the next date
    venueStatus: stage.venueStatus === "open" ? "open" : "",
  }));
  const title = weekday === SATURDAY && plan.interest === "badminton" ? "Another Saturday game" : plan.title;
  const { level = "", landmark = "", firstTimers, access = "", cuisine = "" } = plan.details ?? {};
  const details: DetailsForm = { level, bring: plan.bring, landmark, firstTimers: firstTimers === undefined ? "" : firstTimers ? "yes" : "no", access, cuisine };
  return { title, interest: plan.interest, locality: plan.locality, format: "open-plan", first: first!, second: second ?? null, ...OPEN, circleId: plan.circleId ?? "", details, repeats: plan.id };
}

const toNumber = (text: string) => (text.trim() ? Number(text) : Number.NaN);

function toStage(form: StageForm, paid: boolean): StageDraft {
  const cost: Cost = paid ? { kind: "price", amount: toNumber(form.amount) } : form.costKind === "free" ? { kind: "free" } : { kind: form.costKind, amount: toNumber(form.amount) };
  return { title: form.title, date: form.date, start: form.start, end: form.end, venue: form.venue, cost, capacity: toNumber(form.capacity), ...(form.venueStatus ? { venueStatus: form.venueStatus } : {}) };
}

function toDetails(interest: Interest, { firstTimers, level, cuisine, ...words }: DetailsForm): PlanDetails {
  return tidyDetails({
    ...words, ...(LEVELS[interest]?.options[level] ? { level } : {}),
    ...(firstTimers ? { firstTimers: firstTimers === "yes" } : {}), ...(interest === "food" && cuisine ? { cuisine } : {}),
  });
}

export function toDraft({ title, interest, locality, format, first, second, circleId, freePlaces, weeks, details, repeats }: PlanForm): PlanDraft {
  const paid = format === "paid";
  return {
    title, interest, locality, format,
    stages: second ? [toStage(first, paid), toStage(second, paid)] : [toStage(first, paid)],
    weeks: Number(weeks),
    details: toDetails(interest, details),
    ...(repeats ? { repeats } : {}),
    ...(circleId && !paid ? { circleId } : {}),
    ...(paid ? { freePlaces: toNumber(freePlaces) } : {}),
  };
}
