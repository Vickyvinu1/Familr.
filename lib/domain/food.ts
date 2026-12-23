import type { Outing, Plan } from "./types";

export const FOOD_MODES = {
  home: "A taste of home",
  local: "Something local",
  mix: "A mix",
} as const;
export type FoodMode = keyof typeof FOOD_MODES;

export const CUISINES = {
  karnataka: "Karnataka",
  andhra: "Andhra and Telangana",
  bengali: "Bengali",
  goan: "Goan",
  gujarati: "Gujarati",
  kerala: "Kerala",
  maharashtrian: "Maharashtrian",
  northeast: "North-eastern",
  punjabi: "Punjabi",
  rajasthani: "Rajasthani",
  tamil: "Tamil",
} as const;
export type Cuisine = keyof typeof CUISINES;

export const DIETS = { vegetarian: "Vegetarian", vegan: "Vegan", jain: "Jain", halal: "Halal" } as const;
export type Diet = keyof typeof DIETS;

/** Only what someone chose themselves. Nothing is worked out from a name, a language or a home town. */
export type FoodChoice = { mode: FoodMode | null; cuisines: Cuisine[]; diets: Diet[] };
export const hasFoodChoice = ({ mode, cuisines, diets }: FoodChoice) => Boolean(mode || cuisines.length || diets.length);

/** Said by the place or host, or read by us in a named source. Anything missing is unknown. */
export type Evidence = "self-reported" | "checked";
export type FoodTags = {
  cuisines?: { list: Cuisine[]; evidence: Evidence };
  diets?: Partial<Record<Diet, Evidence | "no">>;
};

const isPlan = (item: Plan | Outing): item is Plan => "stages" in item;
export function tagsOf(item: Plan | Outing): FoodTags {
  if (!isPlan(item)) return item.food ?? {};
  return item.details?.cuisine ? { cuisines: { list: [item.details.cuisine], evidence: "self-reported" } } : {};
}

export type FoodFit = "match" | "unconfirmed" | "no";

/** A dietary need is strict: unknown is never a match. The cuisine is a wish, and can be widened. */
export function foodFit(item: Plan | Outing, choice: FoodChoice): FoodFit {
  if (item.interest !== "food" || !hasFoodChoice(choice)) return "match";
  const { cuisines, diets } = tagsOf(item);
  const need = choice.diets.map((diet) => diets?.[diet]);
  if (need.includes("no")) return "no";
  const list = cuisines?.list;
  const local = list?.includes("karnataka") ?? false;
  const wanted = list?.some((each) => choice.cuisines.includes(each)) ?? false;
  const known = list !== undefined;
  const fits = {
    local,
    home: choice.cuisines.length ? wanted : list?.some((each) => each !== "karnataka") ?? false,
    mix: !choice.cuisines.length || wanted || local,
    none: !choice.cuisines.length || wanted,
  }[choice.mode ?? "none"];
  if (known && !fits) return "no";
  return fits && !need.includes(undefined) ? "match" : "unconfirmed";
}

/** What’s known and what isn’t, in words */
export function foodFacts(item: Plan | Outing): string[] {
  const { cuisines, diets } = tagsOf(item);
  const source = (evidence: Evidence) => (evidence === "checked" ? "checked in a listed source" : isPlan(item) ? "the host says" : "the venue says");
  return [
    ...(cuisines ? [`${cuisines.list.map((each) => CUISINES[each]).join(" and ")} (${source(cuisines.evidence)})`] : []),
    ...Object.entries(diets ?? {}).map(([diet, evidence]) => (evidence === "no" ? `Not ${DIETS[diet as Diet].toLowerCase()}` : `${DIETS[diet as Diet]} (${source(evidence)})`)),
  ];
}

/** The part of someone’s wish that a place hasn’t shown it meets */
export function unknownFood(item: Plan | Outing, choice: FoodChoice): string {
  const { cuisines, diets } = tagsOf(item);
  const missing = [
    ...(!cuisines && (choice.mode === "home" || choice.mode === "local" || choice.cuisines.length) ? ["what cuisine it serves"] : []),
    ...choice.diets.filter((diet) => !diets?.[diet]).map((diet) => `whether it’s ${DIETS[diet].toLowerCase()}`),
  ];
  return new Intl.ListFormat("en-IN").format(missing);
}
