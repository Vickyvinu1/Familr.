import { BUDGETS, COMPANY, INTERESTS, LOCALITIES, type Preferences } from "@/lib/domain/types";

const pick = <T extends object>(options: T, value: string | null): keyof T | null =>
  value !== null && Object.hasOwn(options, value) ? (value as keyof T) : null;

type Params = { get: (name: string) => string | null };

/** Reads filters from a link. Null when the link carries none. */
export function readPreferences(params: Params): Preferences | null {
  const interest = pick(INTERESTS, params.get("interest"));
  const locality = pick(LOCALITIES, params.get("area"));
  const company = pick(COMPANY, params.get("with"));
  const budget = pick(BUDGETS, params.get("budget"));
  if (!interest && !locality && !company && !budget) return null;
  return { interest, locality, company: company ?? "any", budget: budget ?? "any" };
}

export function exploreHref({ interest, locality, company, budget }: Preferences): string {
  const params = new URLSearchParams();
  if (interest) params.set("interest", interest);
  if (locality) params.set("area", locality);
  if (company !== "any") params.set("with", company);
  if (budget !== "any") params.set("budget", budget);
  const query = params.toString();
  return query ? `/explore?${query}` : "/explore";
}
