import { describe, expect, it } from "vitest";
import { dropIntent, keepIntent, readIntent, safePath, takeIntent } from "@/lib/intent";
import { initialState } from "@/lib/demo/catalogue";
import { asGuest } from "@/lib/live/store";
import { changedSince, transition } from "@/lib/domain/transition";
import type { Command, State } from "@/lib/domain/types";

const memory = () => {
  const kept = new Map<string, string>();
  return () => ({ getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => void kept.set(key, value), removeItem: (key: string) => void kept.delete(key) });
};
const NOW = 1_800_000_000_000;
const join: Command = { type: "confirm", stageIds: ["12", "13"], seen: [] };

describe("what someone was doing before signing in", () => {
  it("keeps the exact parts, and is taken once", async () => {
    const store = memory();
    expect(keepIntent(store, { id: "a", command: join, from: "/plans/7", success: "You’re in." }, NOW)).toBe(true);
    const both = await Promise.all([takeIntent(store, NOW), takeIntent(store, NOW)]);
    expect(both.filter(Boolean)).toHaveLength(1);
    expect(both.find(Boolean)).toMatchObject({ command: join, from: "/plans/7" });
  });
  it("runs out after an hour, and can be dropped", async () => {
    const store = memory();
    keepIntent(store, { id: "a", command: join, from: "/plans/7" }, NOW);
    expect(readIntent(store, NOW + 3_600_001)).toBeNull();
    expect(await takeIntent(store, NOW, "b")).toBeNull();
    dropIntent(store);
    expect(readIntent(store, NOW)).toBeNull();
  });
  it("never keeps someone’s words, and ignores what it didn’t write", () => {
    const store = memory();
    expect(keepIntent(store, { id: "a", command: { type: "say", key: "plan-7", body: "private" } as Command, from: "/" }, NOW)).toBe(false);
    for (const value of ["", "x", "{}", JSON.stringify({ id: "a", until: NOW + 1000, command: { type: "delete" } })]) { store().setItem("familr:intent", value); expect(readIntent(store, NOW)).toBeNull(); }
  });
  it.each([
    ["/plans/7", "/plans/7"], ["/explore?interest=badminton,food&area=hsr", "/explore?interest=badminton,food&area=hsr"], ["/explore?next=https://bad.example&area=hsr", "/explore?area=hsr"],
    ["//bad.example", "/home"], ["https://bad.example", "/home"], ["/\\bad.example", "/home"], ["/plans/../desk", "/home"], ["/desk", "/home"], ["javascript:alert(1)", "/home"], [null, "/home"],
  ])("only goes back to our own pages: %s", (from, to) => expect(safePath(from)).toBe(to));
});

describe("a yes to a time and a cost", () => {
  const state: State = { ...initialState(), member: { name: "Asha" } };
  const stage = state.plans.find(({ id }) => id === "easy-badminton-1")!.stages[0];
  const seen = [{ stageId: stage.id, date: stage.date, start: stage.start, cost: stage.cost }];
  const joinSeen = (changes: object): Command => ({ type: "confirm", stageIds: [stage.id], seen: [{ ...seen[0]!, ...changes }] });
  it("holds while nothing has changed", () => {
    expect(changedSince(state, seen)).toBeUndefined();
    expect(transition(state, joinSeen({})).ok).toBe(true);
  });
  it.each([[{ start: "16:00" }], [{ date: "2027-01-10" }], [{ cost: { kind: "share", amount: 120 } }], [{ cost: { kind: "free" } }]])("has to be asked again after %j", (change) => {
    const result = transition(state, joinSeen(change));
    expect(result.ok ? "" : result.error.message).toMatch(/has changed, so nothing was booked/);
  });
});

describe("signing out", () => {
  it("leaves nothing of the person on the screen", () => {
    const demo = initialState();
    const signedIn: State = {
      ...demo, account: { email: "demo@example.test" }, member: { name: "Asha" }, stages: { "lake-walk-loop-1": "confirmed" }, visits: { "lake-lap": ["2027-01-07"] },
      demand: [{ interest: "food", locality: "hsr", slot: "saturday-morning" }], saved: ["lake-lap"], dismissed: ["x"], preferences: { ...demo.preferences, food: { mode: "home", cuisines: ["rajasthani"], diets: ["jain"] } },
      reconnections: { "lake-walk-1": { mutualIds: ["imran"], skipped: false } },
    };
    const after = asGuest(signedIn);
    expect(after).toMatchObject({ account: null, member: null, stages: {}, visits: {}, demand: [], saved: [], dismissed: [], reconnections: {}, people: {} });
    expect(JSON.stringify({ ...after, outings: [] })).not.toMatch(/Asha|rajasthani|jain|demo@example|imran"\]/);
    expect(after.plans.some(({ id }) => id === "lake-walk-1")).toBe(false);
  });
});
