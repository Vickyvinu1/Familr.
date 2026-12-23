import { amountOf, formatRupees } from "./fit";
import { spendLimit } from "./limits";
import { openDays } from "./opening";
import { allPlans, isPast, seatsLeft } from "./selectors";
import { formatRange, formatShortDate } from "./time";
import { INTERESTS, LOCALITIES, type Cost, type Interest, type Locality, type State } from "./types";

/** Something the companion may point to. It can’t name anything that isn’t in this list. */
export type Candidate = { id: string; href: string; title: string; facts: string; /** Rupees, for something that has a price */ amount?: number };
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
  walks: /walk|park|lake|outdoor|green|nature|fresh air|quiet|peace|calm|relax|unwind|run\b|tree/i,
  games: /games?\b|puzzle|indoor|rain|chess|cards|making/i,
};
/** “A game of badminton” isn’t about board games */
const COURT = /badminton|shuttle|racket/i;
const interestsIn = (text: string) => (Object.keys(WORDS) as Interest[]).filter((interest) => WORDS[interest].test(interest === "games" && COURT.test(text) ? text.replace(/\b(?<!board )games?\b/gi, "") : text));

const COMMON = new Set("about after also around below less only over than under back bengaluru easy feel find first from going good have here home just like little long looking love make maybe more morning evening much near nice other place places really some someone something somewhere than that their them there these they thing things this time today tonight tomorrow want what when where which with would your".split(" "));
/** Words worth looking for in titles and descriptions, without their plural */
const wordsIn = (text: string) => [...new Set((text.toLowerCase().match(/\p{L}{4,}/gu) ?? []).filter((word) => !COMMON.has(word)).map((word) => word.replace(/(?<!s)s$/, "")))];

const ALONE = /alone|by myself|on my own|solo|quiet|don’t want company|nobody/i;
const PEOPLE = /people|friend|meet|company|together|group|lonely|join/i;
const HELP = /help|how do i|where (do|can)|bus|metro|move|settle|landlord|register|doctor|school/i;
const TODAY = /today|tonight|now\b/i;
const FREE = /free|no money|cheap|budget|broke/i;

const cost = (value: Cost) => (value.kind === "free" ? "free" : `${formatRupees(value.amount)}`);

/** A circle’s own plans are left out: they’re private, and this list goes to the AI. */
/** Everything it may point to. Someone who names a limit never sees anything above it. */
export function candidates(state: State, text = ""): Candidate[] {
  const limit = spendLimit(text);
  return [
    ...allPlans(state).filter((plan) => !plan.cancelled && !plan.circleId && !isPast(state, plan) && plan.hostId !== "you" && !plan.stages.some((stage) => state.stages[stage.id] === "confirmed")).slice(0, 20).map((plan) => ({
      id: `plan-${plan.id}`, href: `/plans/${plan.id}`, title: plan.title, amount: amountOf(plan.stages[0].cost),
      facts: `With other people. ${INTERESTS[plan.interest]}, ${LOCALITIES[plan.locality]}, ${formatShortDate(plan.stages[0].date)} ${formatRange(plan.stages[0].start, plan.stages[0].end)}, ${cost(plan.stages[0].cost)}, ${seatsLeft(state, plan.stages[0]) ? "has places" : "full, waitlist open"}. ${plan.summary}`,
    })),
    ...state.outings.map((outing) => ({
      id: `outing-${outing.id}`, href: `/plans/${outing.id}`, title: outing.title, amount: amountOf(outing.cost),
      facts: `Alone. ${INTERESTS[outing.interest]}, ${LOCALITIES[outing.locality]}, best ${formatRange(outing.bestFrom, outing.bestTo)}, ${cost(outing.cost)}. ${openDays(outing)}. ${outing.summary}`,
    })),
    ...state.social.communities.map((community) => ({ id: `community-${community.id}`, href: `/community/${community.id}`, title: community.name, facts: `A community to ask in. ${community.about}` })),
    { id: "buddy", href: "/buddy", title: "Ask for a City Buddy", facts: "A volunteer who helps with one practical thing, for free." },
    { id: "create", href: "/create", title: "Make your own plan", facts: "Choose the time and place, and others can join." },
  ].filter(({ amount = 0 }: Candidate) => limit === null || amount <= limit);
}

/** Works without AI: matches words to what is there, and says so. */
export function advise(state: State, text: string): Advice {
  const list = candidates(state, text);
  const { reply, ids } = needsHelp(text) ? { reply: HELP_FIRST, ids: [] } : match(state, text, list);
  const directions = ids.flatMap((id) => list.filter((each) => each.id === id)).map(({ id, title, facts }) => ({ title, why: facts, weigh: "", id, search: null, area: null }));
  return { reply, question: null, directions, taste: null };
}

function match(state: State, text: string, list: Candidate[]): { reply: string; ids: string[] } {
  const interests = interestsIn(text);
  const words = wordsIn(text);
  const limit = spendLimit(text);
  /** Their own words in a title or description, for anything the activities above don’t cover */
  const named = ({ title, summary }: { title: string; summary: string }) => {
    const [name, about] = [wordsIn(title), wordsIn(summary)];
    return words.some((word) => name.includes(word)) ? 3 : words.some((word) => about.includes(word)) ? 2 : 0;
  };
  const locality = (Object.keys(LOCALITIES) as Locality[]).find((key) => text.toLowerCase().includes(LOCALITIES[key].split(" ")[0]!.toLowerCase()));
  const [alone, people, help, today, free] = [ALONE, PEOPLE, HELP, TODAY, FREE].map((pattern) => pattern.test(text));
  if (help && interests.length === 0) {
    const community = state.social.communities.find(({ interest }) => interest === null);
    return { reply: "For something practical, one volunteer or a quick question usually works best.", ids: ["buddy", ...(community ? [`community-${community.id}`] : [])] };
  }
  const score = (item: { interest: Interest; locality: Locality; title: string; summary: string }, value: Cost) =>
    named(item) + (interests.includes(item.interest) ? 4 : 0) + (locality === item.locality ? 2 : 0) + (free ? (value.kind === "free" ? 2 : -2) : 0);
  const known = new Set(list.map(({ id }) => id));
  const found = [
    ...(alone && !people ? [] : allPlans(state)).map((plan) => ({ id: `plan-${plan.id}`, title: plan.title, score: score(plan, plan.stages[0].cost) + (people ? 3 : 0) + (today && plan.stages[0].date !== state.today ? -5 : 0) })),
    ...state.outings.map((outing) => ({ id: `outing-${outing.id}`, title: outing.title, score: score(outing, outing.cost) + (alone || today ? 3 : 0) })),
  ].filter(({ id, score: points }) => known.has(id) && points > 1).sort((a, b) => b.score - a.score)
    // A weekly plan once, not three weeks of it
    .filter(({ title }, index, all) => all.findIndex((each) => each.title === title) === index).slice(0, 3);
  if (found.length === 0) return { reply: "I couldn’t find that on familr yet. You could ask people, or start it yourself.", ids: [...state.social.communities.filter(({ interest }) => interest === null).map(({ id }) => `community-${id}`), "create"] };
  const reason = [interests.map((interest) => INTERESTS[interest].toLowerCase()).join(" and "), locality ? `around ${LOCALITIES[locality]}` : "", alone ? "that you can do alone" : people ? "with other people" : "", limit !== null ? (limit ? `for ${formatRupees(limit)} or less` : "for free") : free ? "without spending much" : ""].filter(Boolean).join(", ");
  return { reply: `Here’s what matches${reason ? ` ${reason}` : ""}. You decide.`, ids: found.map(({ id }) => id) };
}
