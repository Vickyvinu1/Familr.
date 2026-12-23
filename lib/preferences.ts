import { SLOTS } from "@/lib/domain/demand";
import { CUISINES, DIETS, FOOD_MODES } from "@/lib/domain/food";
import { AVAILABILITY, BUDGETS, COMPANY, INTERESTS, LOCALITIES, NO_PREFERENCES, type DemandEntry, type Preferences } from "@/lib/domain/types";
import { WANTS } from "@/lib/domain/wants";

const pick = <T extends object>(options: T, value: unknown): keyof T | null =>
  typeof value === "string" && Object.hasOwn(options, value) ? (value as keyof T) : null;
const pickAll = <T extends object>(options: T, values: unknown): Array<keyof T> =>
  Array.isArray(values) ? [...new Set(values.flatMap((value) => pick(options, value) ?? []))] : [];

type Params = { get: (name: string) => string | null };

/** Reads filters from a link. Null when the link carries none. What someone eats is never in a link, so it comes from `known`. */
export function readPreferences(params: Params, known: Preferences = NO_PREFERENCES): Preferences | null {
  // One interest in older links, several with commas between them now
  const interests = pickAll(INTERESTS, params.get("interest")?.split(","));
  const wants = pickAll(WANTS, params.get("for")?.split(","));
  const locality = pick(LOCALITIES, params.get("area"));
  const company = pick(COMPANY, params.get("with"));
  const budget = pick(BUDGETS, params.get("budget"));
  const availability = pick(AVAILABILITY, params.get("when"));
  if (!interests.length && !wants.length && !locality && !company && !budget && !availability) return null;
  return { interests, wants, locality, company: company ?? "any", budget: budget ?? "any", availability: availability ?? "any", food: known.food };
}

/** Reads what a host was asked for from a link. Null unless all of it is there. */
export function readDemand(params: Params): DemandEntry | null {
  const [interest, locality, slot] = [pick(INTERESTS, params.get("interest")), pick(LOCALITIES, params.get("area")), pick(SLOTS, params.get("slot"))];
  return interest && locality && slot ? { interest, locality, slot } : null;
}

export function exploreHref({ interests, wants, locality, company, budget, availability }: Preferences): string {
  const params: string[] = [];
  if (interests.length) params.push(`interest=${interests.join(",")}`);
  if (locality) params.push(`area=${locality}`);
  if (company !== "any") params.push(`with=${company}`);
  if (budget !== "any") params.push(`budget=${budget}`);
  if (availability !== "any") params.push(`when=${availability}`);
  if (wants.length) params.push(`for=${wants.join(",")}`);
  return params.length ? `/explore?${params.join("&")}` : "/explore";
}

/** Makes sense of anything saved, including profiles from when there was only one interest. */
export function repairPreferences(value: unknown): Preferences {
  if (typeof value !== "object" || value === null) return NO_PREFERENCES;
  const saved = value as Record<string, unknown>;
  const food = (typeof saved.food === "object" && saved.food !== null ? saved.food : {}) as Record<string, unknown>;
  return {
    interests: pickAll(INTERESTS, saved.interests ?? [saved.interest]),
    wants: pickAll(WANTS, saved.wants),
    locality: pick(LOCALITIES, saved.locality),
    company: pick(COMPANY, saved.company) ?? "any",
    budget: pick(BUDGETS, saved.budget) ?? "any",
    availability: pick(AVAILABILITY, saved.availability) ?? "any",
    food: { mode: pick(FOOD_MODES, food.mode), cuisines: pickAll(CUISINES, food.cuisines), diets: pickAll(DIETS, food.diets) },
  };
}

export const isBlank = (preferences: Preferences) => JSON.stringify(preferences) === JSON.stringify(NO_PREFERENCES);
