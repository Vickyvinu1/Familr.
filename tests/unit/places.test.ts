import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { initialState } from "@/lib/demo/catalogue";
import { fromCircles, isCovered, lookAround, osmHref, toPlace, type Row } from "@/lib/domain/nearby";
import { PLACE_TYPES } from "@/lib/domain/place-types";
import { AREA_CENTRES, SEARCHABLE, beenPlaces, savedPlaces, toDo, type PlaceCommand } from "@/lib/domain/places";
import { addDays } from "@/lib/domain/time";
import { transition } from "@/lib/domain/transition";
import { seenTips } from "@/lib/domain/tips";
import { LOCALITIES, type Command, type State } from "@/lib/domain/types";

const start = initialState();
const member: State = { ...start, member: { name: "Asha" } };
const [A, B, C] = ["osm-n10001", "osm-n10002", "osm-n10003"] as const;
const keep = (id: string, stage: "saved" | "todo" = "saved", on: string | null = null): PlaceCommand => ({ type: "keep-place", id, kind: "eat", stage, on });
const run = (state: State, ...commands: PlaceCommand[]) => commands.reduce((now, command) => {
  const result = transition(now, command);
  if (!result.ok) throw new Error(result.error.message);
  return result.state;
}, state);

describe("places from the map", () => {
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
    const full = { ...member, myPlaces: Array.from({ length: 200 }, (_, n) => ({ id: `osm-n2000${n}`, kind: "eat" as const, stage: "saved" as const, on: null, note: "", visits: [] })) };
    expect(transition(full, keep(A)).ok).toBe(false);
    expect(transition(full, keep("osm-n20007", "todo")).ok).toBe(true);
  });
  it("has a centre inside the covered part of the city for every area", () => {
    expect(Object.keys(AREA_CENTRES).sort()).toEqual(Object.keys(LOCALITIES).sort());
    Object.values(AREA_CENTRES).forEach((centre) => expect(isCovered(centre)).toBe(true));
  });
});

const hsr = AREA_CENTRES.hsr;
const row = (n: number, name: string, type: Row[2], north: number, gone?: 1): Row => [`osm-n000000${n}`, name, type, hsr.lat + north / 111.2, hsr.lng, ...(gone ? [gone] : [])] as Row;
const few = [row(1, "Demo Books", "books", 0.5), row(2, "Demo Café", "cafe", 1), row(3, "Closed Café", "cafe", 0.2, 1), row(4, "Far Pottery", "arts_centre", 5), row(5, "Too Far Café", "cafe", 9), row(6, "Bookish Bakes", "bakery", 2)].map(toPlace);
const names = (words: string) => lookAround(few, hsr, { words }).found.map(({ name }) => name);

describe("looking around", () => {
  it("finds a kind of place, leaving out closed and far ones", () => {
    expect(lookAround(few, hsr, { kind: "eat" }).found.map(({ name }) => name)).toEqual(["Demo Café", "Bookish Bakes"]);
  });
  it("looks further only when there’s little close by", () => {
    expect(lookAround(few, hsr, { words: "pottery" })).toMatchObject({ wide: true, found: [{ name: "Far Pottery" }] });
    expect(lookAround(few, hsr, { words: "books" }).wide).toBe(false);
  });
  it("matches names, kinds and everyday words, without accents or filler", () => {
    expect(names("a good cafe near HSR Layout")).toEqual(["Demo Café"]);
    expect(names("somewhere to read")).toEqual(["Demo Books"]);
    expect(names("bookshops")).toContain("Demo Books");
    expect(names("the best place")).toEqual([]);
    expect(names("submarine")).toEqual([]);
  });
  it("links back to the right thing on OpenStreetMap", () => {
    expect(osmHref({ id: "osm-w12345678" })).toBe("https://www.openstreetmap.org/way/12345678");
  });
});

describe("what circles recommend", () => {
  const circle = (id: string, status: "joined" | "invited" = "joined") => ({ id, name: id, planId: null, status, members: [{ id: "nila", name: "Nila", status: "joined" as const }], challengeOn: null });
  const inCircle: State = { ...member, social: { ...member.social, circles: [circle("one"), circle("two", "invited")] } };
  const recommend = (id: string, circleId = "one", note = ""): Command => ({ type: "recommend-place", id, circleId, note });
  const far = "osm-n0000005";
  it("needs a circle the member is in", () => {
    expect(transition(inCircle, recommend(A, "two")).ok).toBe(false);
    expect(transition(inCircle, recommend("<script>")).ok).toBe(false);
    const result = transition(inCircle, recommend(A, "one", " Go early "));
    expect(result.ok && result.state.tips).toEqual([{ circleId: "one", id: A, note: "Go early", by: null }]);
    expect(result.ok && result.state.myPlaces, "it isn’t saved as well").toEqual([]);
    const again = result.ok ? transition(result.state, recommend(A)) : result;
    expect(again.ok && again.state.tips).toHaveLength(1);
    const back = again.ok ? transition(again.state, { type: "unrecommend-place", id: A, circleId: "one" }) : again;
    expect(back.ok && back.state.tips).toEqual([]);
  });
  it("shows only circles they’re in, and nobody they’ve blocked", () => {
    const by = { id: "nila", name: "Nila" };
    const state: State = { ...inCircle, tips: [{ circleId: "one", id: A, note: "", by }, { circleId: "two", id: B, note: "", by }] };
    expect(seenTips(state).map(({ id }) => id)).toEqual([A]);
    expect(seenTips({ ...state, social: { ...state.social, blocked: [by] } })).toEqual([]);
  });
  it("answers the same search, however far, and leaves the rest out", () => {
    const tips = [far, "osm-n0000001"].map((id) => ({ circleId: "one", id, note: "", by: null }));
    expect(fromCircles(few, tips, hsr, { kind: "eat" }).map(({ id }) => id)).toEqual([far]);
    expect(fromCircles(few, tips, hsr, { words: "bookshop" }).map(({ id }) => id)).toEqual(["osm-n0000001"]);
  });
});

describe("our copy of OpenStreetMap", () => {
  const file = JSON.parse(readFileSync("public/osm/places.json", "utf8")) as { source: string; licence: string; places: Row[] };
  it("carries its credit and licence, and only places the database accepts", () => {
    expect(file.source).toContain("OpenStreetMap contributors");
    expect(file.licence).toContain("odbl");
    expect(new Set(file.places.map(([id]) => id)).size).toBe(file.places.length);
    file.places.forEach(([id, name, type, lat, lng]) => {
      expect(id).toMatch(/^osm-[nwr][0-9]{5,}$/);
      expect(name.trim()).not.toBe("");
      expect(PLACE_TYPES).toHaveProperty(type);
      expect(isCovered({ lat, lng })).toBe(true);
    });
  });
  it.each(Object.entries(AREA_CENTRES))("has something of every kind around %s", (_, centre) => {
    const places = file.places.map(toPlace);
    SEARCHABLE.forEach((kind) => expect(lookAround(places, centre, { kind }).found.length).toBeGreaterThan(2));
  });
});
