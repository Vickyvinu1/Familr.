import { PLACE_KINDS, type PlaceKind } from "./places";
import { openThreads } from "./social";
import { formatShortDate } from "./time";
import { LOCALITIES, type Locality, type State } from "./types";

/** Someone’s circles and connections, the only people they can ask or invite. Each is a conversation they already have. */
export const peopleToAsk = (state: State): Record<string, string> =>
  Object.fromEntries(openThreads(state).filter(({ key }) => key.startsWith("circle-") || key.startsWith("direct-")).map(({ key, title }) => [key, title]));

const PLACE_ID = /^osm-[nwr]\d{5,20}$/;
export const placeHref = (id: string) => `/nearby?place=${id}`;
const lines = (...parts: string[]) => parts.map((part) => part.trim()).filter(Boolean).join("\n");

/** The place’s link goes on its own line, and the conversation turns it into a button. */
export const invitation = (name: string, id: string, on: string, words: string) => lines(`Would you like to go to ${name} with me${on ? ` on ${formatShortDate(on)}` : ""}?`, words, placeHref(id));
export const mention = (name: string, id: string, words: string) => lines(`I think you’d like ${name}.`, words, placeHref(id));
/** Area is empty when someone searched by their location, so where they are stays with them. */
export function question(wish: { kind: PlaceKind } | { words: string }, area: Locality | null, words: string): string {
  const what = "kind" in wish ? PLACE_KINDS[wish.kind].label.toLowerCase() : `“${wish.words}”`;
  const link = `/nearby?${new URLSearchParams({ ...(area ? { area } : {}), ...("kind" in wish ? { kind: wish.kind } : { q: wish.words }) })}`;
  return lines(`What would you recommend for ${what}${area ? ` around ${LOCALITIES[area]}` : ""}?`, words, link);
}

/** Only our own map links become links, so nobody can send someone elsewhere this way. */
export function readMessage(body: string): { text: string; href: string | null } {
  const at = body.lastIndexOf("\n");
  const last = body.slice(at + 1);
  const params = last.startsWith("/nearby?") && !/\s/.test(last) ? new URLSearchParams(last.slice(8)) : null;
  const known = params && [...params.keys()].every((key) => ["place", "area", "kind", "q"].includes(key)) && (!params.has("place") || PLACE_ID.test(params.get("place")!));
  return known && at > 0 ? { text: body.slice(0, at), href: `/nearby?${params}` } : { text: body, href: null };
}
