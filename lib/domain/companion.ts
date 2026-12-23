import { formatRupees } from "./fit";
import { openDays } from "./opening";
import { allPlans, isPast, seatsLeft } from "./selectors";
import { formatRange, formatShortDate } from "./time";
import { INTERESTS, LOCALITIES, type Cost, type Interest, type Locality, type State } from "./types";

/** Something the companion may point to. It can’t name anything that isn’t in this list. */
export type Candidate = { id: string; href: string; title: string; facts: string };
/** One way to spend the time: something on familr, or words to look for on the map. */
export type Direction = { title: string; why: string; weigh: string; id: string | null; search: string | null; area: Locality | null };
export type Advice = {
  reply: string;
  /** A small question whose answer would change the suggestions */
  question: { text: string; choices: string[] } | null;
  directions: Direction[];
  /** Something about their taste the member may agree to keep */
  taste: string | null;
};
export type Turn = { from: "member" | "familr"; text: string };
/** After this many questions the assistant has to suggest something */
export const MOST_QUESTIONS = 3;

const DANGER = /\b(suicid\w*|kill (myself|me)|end (my life|it all)|hurt(ing)? myself|harm(ing)? myself|self[- ]?harm|don.?t want to (live|be alive|be here any ?more)|want to die|better off (dead|without me)|no reason to live|(he|she|they|someone|husband|partner|boyfriend|girlfriend)( is| are|’s|'s)? (hit(s|ting)?|beat(s|ing)?|hurt(s|ing)?|follow(s|ing)|threaten(s|ing)?) me|being (attacked|followed)|not safe|unsafe|overdos\w*)\b/i;
/** Checked on the device, before anything is sent to an AI. */
export const needsHelp = (text: string) => DANGER.test(text);
export const HELP_FIRST = "That sounds serious, and you deserve a person rather than a suggestion. If you’re in danger, call 112 now. To talk to someone at any hour, call Tele-MANAS on 14416. It’s free.";

const WORDS: Record<Interest, RegExp> = {
  badminton: /badminton|shuttle|racket|sport|play|game of|exercise|active/i,
  food: /food|eat|breakfast|lunch|dinner|dosa|coffee|hungry|thali|cook|restaurant|café|cafe/i,
  walks: /walk|park|lake|outdoor|green|nature|fresh air|quiet|run\b|tree/i,
  games: /board ?game|puzzle|indoor|rain|chess|cards|making/i,
};
const ALONE = /alone|by myself|on my own|solo|quiet|don’t want company|nobody/i;
const PEOPLE = /people|friend|meet|company|together|group|lonely|join/i;
const HELP = /help|how do i|where (do|can)|bus|metro|move|settle|landlord|register|doctor|school/i;
const TODAY = /today|tonight|now\b/i;
const FREE = /free|no money|cheap|budget|broke/i;

const cost = (value: Cost) => (value.kind === "free" ? "free" : `${formatRupees(value.amount)}`);

/** A circle’s own plans are left out: they’re private, and this list goes to the AI. */
export function candidates(state: State): Candidate[] {
  return [
    ...allPlans(state).filter((plan) => !plan.cancelled && !plan.circleId && !isPast(state, plan) && plan.hostId !== "you" && !plan.stages.some((stage) => state.stages[stage.id] === "confirmed")).slice(0, 20).map((plan) => ({
      id: `plan-${plan.id}`, href: `/plans/${plan.id}`, title: plan.title,
      facts: `With other people. ${INTERESTS[plan.interest]}, ${LOCALITIES[plan.locality]}, ${formatShortDate(plan.stages[0].date)} ${formatRange(plan.stages[0].start, plan.stages[0].end)}, ${cost(plan.stages[0].cost)}, ${seatsLeft(state, plan.stages[0]) ? "has places" : "full, waitlist open"}. ${plan.summary}`,
    })),
    ...state.outings.map((outing) => ({
      id: `outing-${outing.id}`, href: `/plans/${outing.id}`, title: outing.title,
      facts: `Alone. ${INTERESTS[outing.interest]}, ${LOCALITIES[outing.locality]}, best ${formatRange(outing.bestFrom, outing.bestTo)}, ${cost(outing.cost)}. ${openDays(outing)}. ${outing.summary}`,
    })),
    ...state.social.communities.map((community) => ({ id: `community-${community.id}`, href: `/community/${community.id}`, title: community.name, facts: `A community to ask in. ${community.about}` })),
    { id: "buddy", href: "/buddy", title: "Ask for a City Buddy", facts: "A volunteer who helps with one practical thing, for free." },
    { id: "create", href: "/create", title: "Make your own plan", facts: "Choose the time and place, and others can join." },
  ];
}

/** Works without AI: matches words to what is there, and says so. */
export function advise(state: State, text: string): Advice {
  const list = candidates(state);
  const { reply, ids } = needsHelp(text) ? { reply: HELP_FIRST, ids: [] } : match(state, text, list);
  const directions = ids.flatMap((id) => list.filter((each) => each.id === id)).map(({ id, title, facts }) => ({ title, why: facts, weigh: "", id, search: null, area: null }));
  return { reply, question: null, directions, taste: null };
}

function match(state: State, text: string, list: Candidate[]): { reply: string; ids: string[] } {
  const interests = (Object.keys(WORDS) as Interest[]).filter((interest) => WORDS[interest].test(text));
  const locality = (Object.keys(LOCALITIES) as Locality[]).find((key) => text.toLowerCase().includes(LOCALITIES[key].split(" ")[0]!.toLowerCase()));
  const [alone, people, help, today, free] = [ALONE, PEOPLE, HELP, TODAY, FREE].map((pattern) => pattern.test(text));
  if (help && interests.length === 0) {
    const community = state.social.communities.find(({ interest }) => interest === null);
    return { reply: "For something practical, one volunteer or a quick question usually works best.", ids: ["buddy", ...(community ? [`community-${community.id}`] : [])] };
  }
  const score = (item: { interest: Interest; locality: Locality }, value: Cost) =>
    (interests.includes(item.interest) ? 4 : 0) + (locality === item.locality ? 2 : 0) + (free ? (value.kind === "free" ? 2 : -2) : 0);
  const known = new Set(list.map(({ id }) => id));
  const found = [
    ...(alone && !people ? [] : allPlans(state)).map((plan) => ({ id: `plan-${plan.id}`, score: score(plan, plan.stages[0].cost) + (people ? 3 : 0) + (today && plan.stages[0].date !== state.today ? -5 : 0) })),
    ...state.outings.map((outing) => ({ id: `outing-${outing.id}`, score: score(outing, outing.cost) + (alone || today ? 3 : 0) })),
  ].filter(({ id, score: points }) => known.has(id) && points > 1).sort((a, b) => b.score - a.score).slice(0, 3);
  if (found.length === 0) return { reply: "I couldn’t match that to anything on familr. You could ask people, or start it yourself.", ids: [...state.social.communities.filter(({ interest }) => interest === null).map(({ id }) => `community-${id}`), "create"] };
  const reason = [interests.map((interest) => INTERESTS[interest].toLowerCase()).join(" and "), locality ? `around ${LOCALITIES[locality]}` : "", alone ? "that you can do alone" : people ? "with other people" : "", free ? "without spending much" : ""].filter(Boolean).join(", ");
  return { reply: `Here’s what matches${reason ? ` ${reason}` : ""}. You decide.`, ids: found.map(({ id }) => id) };
}
