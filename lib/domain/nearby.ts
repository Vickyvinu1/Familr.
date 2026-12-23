import { COVERED, PLACE_TYPES, type PlaceType } from "./place-types";
import type { PlaceKind, Point } from "./places";
import type { Tip } from "./tips";
import { LOCALITIES } from "./types";

/** A place OpenStreetMap lists in Bengaluru */
export type Place = Point & { id: string; name: string; type: PlaceType; kind: PlaceKind; /** Someone may have kept it before it closed */ gone: boolean };
export type Row = [id: string, name: string, type: PlaceType, lat: number, lng: number, gone?: 1];
export const toPlace = ([id, name, type, lat, lng, gone]: Row): Place => ({ id, name, type, kind: PLACE_TYPES[type][0], lat, lng, gone: gone === 1 });

export const isCovered = ({ lat, lng }: Point) => lat >= COVERED.south && lat <= COVERED.north && lng >= COVERED.west && lng <= COVERED.east;
/** Straight-line kilometres, close enough across one city */
export const distance = (a: Point, b: Point) => Math.hypot((a.lat - b.lat) * 111.2, (a.lng - b.lng) * 111.2 * Math.cos((a.lat * Math.PI) / 180));

const NEAR_KM = 2.5;
export const WIDE_KM = 7;
const ENOUGH = 6;

/** What people call things, and where to look for them */
const MEANS: Array<[RegExp, PlaceType[]]> = [
  [/^(dosa|idli|tiffin|thali|biryani|lunch|dinner|meal|food|eat|curry|breakfast)/, ["restaurant", "fast_food"]], [/^(coffee|tea|chai|brunch|cafe|work)/, ["cafe", "coffee"]],
  [/^(cake|bread|pastr)/, ["bakery"]], [/^(dessert|sweet|mithai)/, ["confectionery", "ice_cream", "chocolate"]], [/^(beer|drink|brew|cocktail)/, ["pub", "bar"]],
  [/^(film|movie)/, ["cinema"]], [/^(play|drama|show|comedy|concert|gig)$/, ["theatre", "arts_centre"]], [/^(paint|draw|exhibit|artist)/, ["art", "gallery", "arts_centre"]],
  [/^(potter|ceramic|clay|make|craft|wood|sew|knit|handmade)/, ["craft", "makerspace", "arts_centre"]], [/^(book|read|novel)/, ["books", "library"]], [/^(guitar|piano|sing|instrument)/, ["music"]],
  [/^(salsa|ballet|zumba|dance|dancing)/, ["dance", "arts_centre"]], [/^(swim|pool)/, ["swimming_pool"]], [/^(shuttle)/, ["badminton"]], [/^(soccer|futsal|turf)/, ["football", "sports_centre"]],
  [/^(exercise|workout|weights|fitness)/, ["gym", "sports_centre"]], [/^(badminton|tennis|squash|basketball|volleyball)/, ["sports_centre"]], [/^(walk|run|jog|stroll|nature|green|picnic)/, ["park", "garden", "lake"]], [/^(kids|children)/, ["playground", "park"]], [/^(bird|sunrise|sunset)/, ["lake", "park"]],
];
const EMPTY = new Set(["a", "an", "the", "in", "at", "on", "to", "for", "of", "and", "or", "with", "near", "nearby", "around", "me", "my", "some", "somewhere", "place", "places", "spot", "spots", "class", "classes", "lesson", "lessons", "good", "best", "nice", "live", "club", "quiet", "calm", "cheap", "local", "cozy", "cosy", "south", "north", "indian",
  ...Object.values(LOCALITIES).flatMap((name) => name.toLowerCase().split(" "))]);
const plain = (words: string) => words.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const tokens = (words: string) => plain(words).split(/[^\p{L}\p{N}]+/u).filter((word) => word.length > 1 && !EMPTY.has(word));
const stem = (word: string) => (word.length > 4 ? word.replace(/(ies|es|s)$/, "") : word);

/** How well a place answers what was typed: its name counts most, then what it is */
function matcher(words: string) {
  const wanted = tokens(words).map((word) => ({ word: stem(word), types: new Set(MEANS.flatMap(([pattern, types]) => (pattern.test(word) ? types : []))) }));
  return (place: Place) => {
    const name = plain(place.name).split(/[^\p{L}\p{N}]+/u);
    const label = plain(PLACE_TYPES[place.type][1]);
    const points = wanted.map(({ word, types }) => (name.some((part) => part.startsWith(word)) ? 3 : label.includes(word) ? 2 : types.has(place.type) ? 1 : 0));
    return points.every(Boolean) ? points.reduce<number>((sum, each) => sum + each, 0) : 0;
  };
}

export type Wish = { kind: PlaceKind } | { words: string };
export type Found = Place & { km: number };
/** Above zero for a place that answers the wish */
const scorer = (wish: Wish): ((place: Place) => number) => ("kind" in wish ? (place) => Number(place.kind === wish.kind) : tokens(wish.words).length ? matcher(wish.words) : () => 0);

/** Looks close by first, and further out only when there’s little. Runs on the device, so what someone looks for goes nowhere. */
export function lookAround(places: readonly Place[], centre: Point, wish: Wish): { found: Found[]; wide: boolean } {
  const score = scorer(wish);
  const all = places.flatMap((place) => {
    const km = distance(centre, place);
    const points = place.gone || km > WIDE_KM ? 0 : score(place);
    return points ? [{ place: { ...place, km }, points }] : [];
  }).sort((a, b) => b.points - a.points || a.place.km - b.place.km).map(({ place }) => place);
  const near = all.filter(({ km }) => km <= NEAR_KM);
  return near.length >= ENOUGH || near.length === all.length ? { found: near, wide: false } : { found: all, wide: true };
}

export type Recommended = Found & { tips: Tip[] };
/** Everything circles recommend for the same wish, nearest first and however far, as a friend’s word is worth a trip */
export function fromCircles(places: readonly Place[], tips: readonly Tip[], centre: Point, wish: Wish): Recommended[] {
  const byPlace = new Map<string, Tip[]>();
  for (const tip of tips) byPlace.set(tip.id, [...(byPlace.get(tip.id) ?? []), tip]);
  const score = scorer(wish);
  return places.filter((place) => byPlace.has(place.id) && !place.gone && score(place) > 0)
    .map((place) => ({ ...place, km: distance(centre, place), tips: byPlace.get(place.id)! })).sort((a, b) => a.km - b.km);
}

export const typeLabel = (place: Pick<Place, "type">) => PLACE_TYPES[place.type][1];
export const formatKm = (km: number) => (km < 0.95 ? `${Math.max(100, Math.round(km * 10) * 100)} m` : `${km.toFixed(1)} km`);
/** Only links. Nothing is sent to either until someone follows one. */
export const googleHref = (place: Place) => `https://www.google.com/maps/search/?${new URLSearchParams({ api: "1", query: `${place.name}, Bengaluru` })}`;
export const osmHref = ({ id }: Pick<Place, "id">) => { const [, kind, number] = /^osm-([nwr])0*(\d+)$/.exec(id) ?? []; return `https://www.openstreetmap.org/${{ n: "node", w: "way", r: "relation" }[kind ?? "n"]}/${number}`; };
