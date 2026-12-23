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
};
export type PlanForm = {
  title: string;
  interest: Interest;
  locality: Locality;
  format: Plan["format"];
  first: StageForm;
  second: StageForm | null;
};

const SATURDAY = 6;
const START: Record<Slot, { weekday: number; start: string; end: string }> = {
  "saturday-morning": { weekday: 6, start: "08:00", end: "09:00" },
  "sunday-morning": { weekday: 0, start: "09:00", end: "10:00" },
  "weekday-evening": { weekday: 3, start: "19:00", end: "20:00" },
};
const PART: Record<Interest, string> = { badminton: "Badminton", food: "Meal", walks: "Walk", games: "Games" };

export function blankForm(today: string, interest: Interest = "badminton", locality: Locality = "hsr", slot: Slot = "saturday-morning"): PlanForm {
  const { weekday, start, end } = START[slot];
  return {
    title: "",
    interest,
    locality,
    format: "open-plan",
    first: { title: PART[interest], date: nextWeekday(today, weekday), start, end, venue: "", costKind: "free", amount: "", capacity: "6" },
    second: null,
  };
}

export const breakfastAfter = (first: StageForm): StageForm => ({
  title: "Breakfast", date: first.date, start: first.end, end: "", venue: "", costKind: "venue", amount: "150", capacity: first.capacity,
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
    costKind: stage.cost.kind,
    amount: stage.cost.kind === "free" ? "" : String(stage.cost.amount),
    capacity: String(stage.capacity),
  }));
  const title = weekday === SATURDAY && plan.interest === "badminton" ? "Another Saturday game" : plan.title;
  return { title, interest: plan.interest, locality: plan.locality, format: "open-plan", first: first!, second: second ?? null };
}

const toNumber = (text: string) => (text.trim() ? Number(text) : Number.NaN);

function toStage(form: StageForm): StageDraft {
  const cost: Cost = form.costKind === "free" ? { kind: "free" } : { kind: form.costKind, amount: toNumber(form.amount) };
  return { title: form.title, date: form.date, start: form.start, end: form.end, venue: form.venue, cost, capacity: toNumber(form.capacity) };
}

export function toDraft({ title, interest, locality, format, first, second }: PlanForm): PlanDraft {
  return { title, interest, locality, format, stages: second ? [toStage(first), toStage(second)] : [toStage(first)] };
}
