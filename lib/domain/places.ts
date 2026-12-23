import { addDays } from "./time";
import { LOCALITIES, type Locality, type Result, type State } from "./types";

/** What someone might go out for */
export const PLACE_KINDS = {
  eat: { label: "Food and drink", unnamed: "Somewhere to eat" },
  fun: { label: "Entertainment", unnamed: "Somewhere fun" },
  sport: { label: "Sports", unnamed: "Somewhere to play" },
  hobby: { label: "Hobbies", unnamed: "Somewhere for a hobby" },
  outdoors: { label: "Outdoors", unnamed: "Somewhere outdoors" },
  other: { label: "Something else", unnamed: "Somewhere you found" },
} as const satisfies Record<string, { label: string; unnamed: string }>;
export type PlaceKind = keyof typeof PLACE_KINDS;
export const SEARCHABLE = ["eat", "fun", "sport", "hobby", "outdoors"] as const satisfies PlaceKind[];

export type Point = { lat: number; lng: number };
/** Roughly the middle of each area, to open the map on */
export const AREA_CENTRES: Record<Locality, Point> = {
  hsr: { lat: 12.9116, lng: 77.6389 },
  indiranagar: { lat: 12.9784, lng: 77.6408 },
  koramangala: { lat: 12.9352, lng: 77.6245 },
  jayanagar: { lat: 12.9299, lng: 77.5826 },
  whitefield: { lat: 12.9698, lng: 77.75 },
};
export const FIRST_AREA = Object.keys(LOCALITIES)[0] as Locality;

/** A place on the map that a member keeps. Its name and position come from our copy of OpenStreetMap, by ID. */
export type MyPlace = {
  id: string;
  kind: PlaceKind;
  stage: "saved" | "todo" | "been";
  /** The day someone means to go, if they’ve picked one */
  on: string | null;
  note: string;
  visits: string[];
};
export type PlaceCommand =
  | { type: "keep-place"; id: string; kind: PlaceKind; stage: "saved" | "todo"; on: string | null }
  | { type: "drop-place"; id: string }
  | { type: "note-place"; id: string; note: string }
  | { type: "went-place"; id: string };

export const isPlaceCommand = (command: { type: string }): command is PlaceCommand => ["keep-place", "drop-place", "note-place", "went-place"].includes(command.type);
export const findPlace = (state: State, id: string) => state.myPlaces.find((place) => place.id === id);


const MOST = 200;
const PLACE_ID = /^[A-Za-z0-9_-]{10,255}$/;

/** The live app’s copy of these rules is private.act_place in the database. */
export function placeTransition(state: State, command: PlaceCommand): Result {
  const fail = (message: string): Result => ({ ok: false, error: { message } });
  const done = (myPlaces: MyPlace[]): Result => ({ ok: true, state: { ...state, myPlaces } });
  const known = findPlace(state, command.id);
  const change = (update: Partial<MyPlace>) => done(state.myPlaces.map((place) => (place.id === command.id ? { ...place, ...update } : place)));
  switch (command.type) {
    case "keep-place": {
      if (!PLACE_ID.test(command.id) || !Object.hasOwn(PLACE_KINDS, command.kind)) return fail("We couldn’t save that place.");
      if (command.on && (command.on < state.today || command.on > addDays(state.today, 28))) return fail("Choose a date in the next four weeks.");
      const on = command.stage === "todo" ? command.on : null;
      if (known) return change({ stage: command.stage, on });
      if (state.myPlaces.length >= MOST) return fail("You’ve kept 200 places. Remove one to add another.");
      return done([...state.myPlaces, { id: command.id, kind: command.kind, stage: command.stage, on, note: "", visits: [] }]);
    }
    case "drop-place":
      return done(state.myPlaces.filter(({ id }) => id !== command.id));
    case "note-place":
      if (!known) return fail("Save this place first.");
      if (command.note.trim().length > 200) return fail("Keep it under 200 characters.");
      return change({ note: command.note.trim() });
    case "went-place":
      if (!known) return fail("Save this place first.");
      return change({ stage: "been", on: null, visits: known.visits.includes(state.today) ? known.visits : [...known.visits, state.today] });
  }
}

/** Those with a day first, soonest first. Then the latest added. */
export const toDo = (state: State) =>
  state.myPlaces.filter(({ stage }) => stage === "todo").reverse().sort((a, b) => (a.on ?? "9").localeCompare(b.on ?? "9"));
export const savedPlaces = (state: State) => state.myPlaces.filter(({ stage }) => stage === "saved").reverse();
export const beenPlaces = (state: State) => state.myPlaces.filter(({ stage }) => stage === "been").sort((a, b) => b.visits.at(-1)!.localeCompare(a.visits.at(-1)!));
