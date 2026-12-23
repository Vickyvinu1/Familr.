import type { Interest, Preferences, State } from "./types";
import { exploreHref } from "../preferences";

/** What someone hopes for, in their words. Only some of these are activities familr has. */
export const WANTS = {
  sport: "Playing badminton again",
  food: "Food that tastes familiar",
  outdoors: "A green place to walk",
  hobbies: "Board games around a table",
  people: "Meeting people, at my own pace",
  local: "Getting to know the city",
  help: "Help with something practical",
  new: "Trying something new",
} as const;
export type Want = keyof typeof WANTS;
/** The ones with a picture and a list of their own come first. The rest sit behind “More to choose from”. */
export const FIRST_WANTS: Want[] = ["sport", "food", "outdoors", "hobbies"];
export const MORE_WANTS: Want[] = ["people", "local", "help", "new"];

const INTEREST_OF: Partial<Record<Want, Interest>> = { sport: "badminton", food: "food", outdoors: "walks", hobbies: "games" };
export const interestsFor = (wants: Want[]): Interest[] => wants.flatMap((want) => INTEREST_OF[want] ?? []);

/** Includes interests chosen on Explore, or before there were any wants to choose */
export const wantsIn = ({ wants, interests }: Preferences): Want[] =>
  (Object.keys(WANTS) as Want[]).filter((want) => { const interest = INTEREST_OF[want]; return interest ? interests.includes(interest) : wants.includes(want); });

export function toggleWant(preferences: Preferences, want: Want): Preferences {
  const now = wantsIn(preferences);
  const wants = now.includes(want) ? now.filter((each) => each !== want) : [...now, want];
  return { ...preferences, wants, interests: interestsFor(wants) };
}

/** Someone who only wants help goes straight to it. Everyone else starts from what’s on. */
export const destination = (preferences: Preferences): string =>
  preferences.wants.length === 1 && preferences.wants[0] === "help" ? "/buddy" : exploreHref(preferences);

export type Route = { href: string; text: string; link: string };
/** Where to take the hopes that a list of activities can’t answer. Never points to something that isn’t there. */
export function routesFor(state: State, preferences: Preferences): Route[] {
  const { wants } = preferences;
  const { communities } = state.social;
  const settling = communities.find(({ interest }) => interest === null);
  const hobby = communities.find(({ interest }) => interest === "games");
  const everywhere = { ...preferences, interests: [], wants: [] };
  return [
    ...(wants.includes("help") ? [{ text: "For something practical, one person can help.", href: "/buddy", link: "Find a City Buddy" }] : []),
    ...(wants.includes("help") && settling ? [{ text: "Or ask people who moved here before you.", href: `/community/${settling.id}`, link: `Ask in ${settling.name}` }] : []),
    ...(wants.includes("hobbies") && hobby ? [{ text: "Looking for others with the same hobby?", href: `/community/${hobby.id}`, link: `See ${hobby.name}` }] : []),
    ...(wants.includes("local") && preferences.interests.length ? [{ text: "To get to know the city alone:", href: exploreHref({ ...everywhere, company: "alone" }), link: "See places to explore" }] : []),
    ...(wants.includes("new") && preferences.interests.length ? [{ text: "To try something different:", href: exploreHref(everywhere), link: "See every activity" }] : []),
  ];
}
