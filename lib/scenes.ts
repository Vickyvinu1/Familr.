import type { Community } from "./domain/social-types";
import type { Interest, Outing, Plan } from "./domain/types";

/** Illustrations in public/scenes, drawn by brand/scenes/render.mjs */
export type SceneName =
  | "lake-dawn" | "lake-morning" | "lake-lotus" | "lake-evening" | "glasshouse" | "park-path" | "old-street" | "photo-walk" | "family-park"
  | "court-morning" | "court-lights" | "sports-hall" | "racket-close" | "practice-wall"
  | "potluck" | "dosa" | "filter-coffee" | "coffee-friends" | "thali" | "biryani" | "terrace-dinner"
  | "board-game" | "games-night" | "puzzle" | "block-printing" | "bookshop"
  | "circles" | "community" | "buddy" | "rewards" | "create" | "ask" | "first-day";

/** What the words say, most particular first. Two choices keep neighbours from looking the same. */
const WORDS: Array<[RegExp, SceneName, SceneName?]> = [
  [/photo|camera|sunrise walk/, "photo-walk"],
  [/famil(y|ies)|kids|children/, "family-park"],
  [/book ?shop|library|reading/, "bookshop"],
  [/print|craft|pottery|clay|paint/, "block-printing"],
  [/puzzle|jigsaw/, "puzzle"],
  [/biryani/, "biryani"],
  [/thali|kerala|meals|sadya/, "thali"],
  [/dosa|tiffin|idli/, "dosa"],
  [/supper|terrace|dinner/, "terrace-dinner"],
  [/potluck|dish|lunch|states/, "potluck"],
  [/coffee|chai/, "filter-coffee", "coffee-friends"],
  [/lalbagh|garden|botanical/, "glasshouse"],
  [/street|market|avenue|heritage/, "old-street"],
  [/lake|kere\b/, "lake-dawn", "lake-lotus"],
  [/wall|practice/, "practice-wall"],
  [/rally|evening game|under lights/, "court-lights"],
  [/doubles|weekday|weeknight/, "sports-hall"],
  [/beginner|first|new to/, "court-morning"],
  [/strategy|chess|two-hour/, "board-game"],
  [/same side|co-?op|table/, "games-night"],
];
const COURTS = new Set<SceneName>(["practice-wall", "court-lights", "sports-hall", "court-morning"]);
const USUAL: Record<Interest, { early: SceneName[]; late: SceneName[] }> = {
  badminton: { early: ["court-morning", "racket-close"], late: ["sports-hall", "racket-close", "court-lights"] },
  walks: { early: ["park-path", "old-street"], late: ["lake-evening", "old-street"] },
  food: { early: ["coffee-friends", "potluck"], late: ["terrace-dinner", "biryani"] },
  games: { early: ["board-game", "games-night"], late: ["games-night", "board-game"] },
};
const OUTINGS: Record<string, SceneName> = {
  "agara-lake": "lake-dawn", "halasuru-lake": "lake-morning", sheelavanthakere: "lake-lotus", "lalbagh-walk": "glasshouse",
  "mtr-hsr": "dosa", "mtr-lalbagh-road": "filter-coffee", moplahs: "thali", "meeple-syrup": "games-night", "standing-coffee": "filter-coffee", "tree-walk": "park-path",
};

const pick = (choices: SceneName[], id: string) => {
  const number = Number(/\d+$/.exec(id)?.[0] ?? [...id].reduce((sum, letter) => sum + letter.charCodeAt(0), 0));
  return choices[number % choices.length]!;
};

/** The same plan always gets the same picture. */
export function sceneFor(item: Pick<Plan, "id" | "title" | "interest"> & Partial<Pick<Plan, "stages">> | Outing): SceneName {
  const known = OUTINGS[item.id];
  if (known) return known;
  const start = "stages" in item && item.stages ? item.stages[0].start : "bestFrom" in item ? item.bestFrom : "09:00";
  const late = start >= "16:00";
  const title = item.title.toLowerCase();
  for (const [words, first, second] of WORDS) {
    if (!words.test(title)) continue;
    if (first === "family-park" && item.interest === "games") continue;
    if (COURTS.has(first) && item.interest !== "badminton") continue;
    if (first === "lake-dawn" && late) return "lake-evening";
    return pick(second ? [first, second] : [first], item.id);
  }
  return pick(USUAL[item.interest][late ? "late" : "early"], item.id);
}

export const INTEREST_SCENES: Record<Interest, SceneName> = { badminton: "court-morning", food: "dosa", walks: "lake-dawn", games: "board-game" };

export function communityScene({ name, interest }: Pick<Community, "name" | "interest">): SceneName {
  if (/photo/i.test(name)) return "photo-walk";
  if (/kannada|language|speak/i.test(name)) return "old-street";
  if (/famil|parent/i.test(name)) return "family-park";
  if (interest === "food") return "potluck";
  if (interest === "walks") return "park-path";
  return interest ? INTEREST_SCENES[interest] : "first-day";
}
