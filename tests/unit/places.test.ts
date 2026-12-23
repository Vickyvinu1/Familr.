import { describe, expect, it } from "vitest";
import { initialState } from "@/lib/demo/catalogue";
import { AREA_CENTRES, PLACE_KINDS, SEARCHABLE, beenPlaces, googleHref, savedPlaces, toDo, type PlaceCommand } from "@/lib/domain/places";
import { addDays } from "@/lib/domain/time";
import { transition } from "@/lib/domain/transition";
import { LOCALITIES, type State } from "@/lib/domain/types";
import { mapsConfig } from "@/lib/maps/config";

const start = initialState();
const member: State = { ...start, member: { name: "Asha" } };
const [A, B, C] = ["ChIJdemoplaceA", "ChIJdemoplaceB", "ChIJdemoplaceC"] as const;
const keep = (id: string, stage: "saved" | "todo" = "saved", on: string | null = null): PlaceCommand => ({ type: "keep-place", id, kind: "eat", stage, on });
const run = (state: State, ...commands: PlaceCommand[]) => commands.reduce((now, command) => {
  const result = transition(now, command);
  if (!result.ok) throw new Error(result.error.message);
  return result.state;
}, state);

describe("places from Google", () => {
  it("asks a guest to join before keeping anything", () => {
    expect(transition({ ...start, member: null }, keep(A)).ok).toBe(false);
  });
  it("moves a place from saved to to do to been, and keeps the visits when it goes back", () => {
    const planned = run(member, keep(A), keep(A, "todo", addDays(start.today, 3)));
    expect(toDo(planned)).toMatchObject([{ id: A, on: addDays(start.today, 3) }]);
    const went = run(planned, { type: "went-place", id: A }, { type: "went-place", id: A });
    expect(beenPlaces(went)).toMatchObject([{ id: A, on: null, visits: [start.today] }]);
    expect(savedPlaces(run(went, keep(A)))).toMatchObject([{ id: A, visits: [start.today] }]);
  });
  it("lists the soonest day first and undated places last", () => {
    const state = run(member, keep(A, "todo"), keep(B, "todo", addDays(start.today, 9)), keep(C, "todo", addDays(start.today, 2)));
    expect(toDo(state).map(({ id }) => id)).toEqual([C, B, A]);
  });
  it.each([
    ["a day that has passed", keep(A, "todo", addDays(start.today, -1))],
    ["a day too far ahead", keep(A, "todo", addDays(start.today, 29))],
    ["something that isn’t a place ID", keep("<script>")],
    ["a note on a place that isn’t kept", { type: "note-place", id: A, note: "Hi" } as PlaceCommand],
    ["a visit to a place that isn’t kept", { type: "went-place", id: A } as PlaceCommand],
  ])("refuses %s", (_, command) => { expect(transition(member, command).ok).toBe(false); });
  it("keeps only the ID and the member’s own words", () => {
    const state = run(member, keep(A), { type: "note-place", id: A, note: "  Quiet on weekdays " });
    expect(state.myPlaces).toEqual([{ id: A, kind: "eat", stage: "saved", on: null, note: "Quiet on weekdays", visits: [] }]);
    expect(run(state, { type: "drop-place", id: A }).myPlaces).toEqual([]);
  });
  it("stops at 200 but still lets known places change", () => {
    const full = { ...member, myPlaces: Array.from({ length: 200 }, (_, n) => ({ id: `ChIJdemoplace${n}`, kind: "eat" as const, stage: "saved" as const, on: null, note: "", visits: [] })) };
    expect(transition(full, keep(A)).ok).toBe(false);
    expect(transition(full, keep("ChIJdemoplace7", "todo")).ok).toBe(true);
  });
  it("has something to search for in every kind, and a centre for every area", () => {
    expect(SEARCHABLE).not.toContain("other");
    SEARCHABLE.forEach((kind) => expect(PLACE_KINDS[kind].types.length).toBeGreaterThan(0));
    expect(Object.keys(AREA_CENTRES).sort()).toEqual(Object.keys(LOCALITIES).sort());
    expect(googleHref("a&b")).toContain("query_place_id=a%26b");
  });
});

describe("the map’s key", () => {
  it("keeps the map closed without a key, and with a key nobody has switched on", () => {
    expect(mapsConfig({})).toBeNull();
    expect(mapsConfig({ GOOGLE_MAPS_KEY: "  ", GOOGLE_MAPS_OPEN: "on" })).toBeNull();
    expect(mapsConfig({ GOOGLE_MAPS_KEY: "test-only" })).toBeNull();
  });
  it("uses Google’s demo map style until we have our own", () => {
    expect(mapsConfig({ GOOGLE_MAPS_KEY: "test-only", GOOGLE_MAPS_OPEN: "on" })).toEqual({ key: "test-only", mapId: "DEMO_MAP_ID" });
  });
});
