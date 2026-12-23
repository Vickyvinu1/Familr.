import { describe, expect, it } from "vitest";
import { bucket, clean, createTracker, EVENTS, outcomesOf, type Details, type Event } from "@/lib/analytics/events";
import { initialState } from "@/lib/demo/catalogue";
import { transition } from "@/lib/domain/transition";
import type { Command, State } from "@/lib/domain/types";

const collect = (mode: Event["mode"] = "test") => { const events: Event[] = []; return { events, track: createTracker({ mode, visit: "v", now: () => 1, send: (event) => events.push(event) }) }; };
const member: State = { ...initialState(), member: { name: "Asha" } };
/** What the app does around each command */
const play = (from: State, ...commands: Command[]) => {
  const { events, track } = collect();
  let state = from;
  for (const command of commands) {
    const result = transition(state, command);
    if (!result.ok) continue;
    outcomesOf(command, state, result.state).forEach(({ name, details, key }) => track(name, details, key));
    state = result.state;
  }
  return { events, state, names: events.map(({ name }) => name) };
};
const stageIds = ["easy-badminton-game-1"];

describe("events", () => {
  it("counts a confirmation once, however often it’s sent", () => {
    expect(play(member, { type: "confirm", stageIds }, { type: "confirm", stageIds }).names).toEqual(["join_confirmed"]);
  });
  it("counts nothing for a join that failed", () => {
    expect(play(member, { type: "confirm", stageIds: ["saturday-badminton-game-1"] }).names).toEqual([]);
  });
  it("follows a place from the waitlist to being there", () => {
    const id = "saturday-badminton-game-1";
    expect(play(member, { type: "join-waitlist", stageId: id }, { type: "demo-release-place", stageId: id }, { type: "confirm", stageIds: [id] }, { type: "demo-advance" }).names)
      .toEqual(["waitlist_joined", "join_confirmed", "offer_accepted", "attendance_confirmed"]);
  });
  it("records solo visits and requests without saying what or where", () => {
    const entry = { interest: "food", locality: "hsr", slot: "saturday-morning" } as const;
    const { events } = play(member, { type: "log-visit", outingId: "lake-lap" }, { type: "log-visit", outingId: "lake-lap" }, { type: "register-demand", entry }, { type: "register-demand", entry });
    expect(events.map(({ name, category }) => [name, category])).toEqual([["solo_visit_logged", "walks"], ["demand_registered", "food"]]);
    expect(JSON.stringify(events)).not.toMatch(/lake-lap|hsr|saturday/);
  });
  it("says only what each event may say", () => {
    const nosy = { surface: "explore", category: "food", results: "1-3", plan: "7", name: "Asha", email: "a@example.test", area: "hsr", cuisine: "rajasthani" } as Details;
    for (const name of Object.keys(EVENTS) as Array<keyof typeof EVENTS>) expect(Object.keys(clean(name, nosy)).every((key) => (EVENTS[name] as readonly string[]).includes(key))).toBe(true);
    expect(clean("search_completed", { surface: "explore", category: "Asha" as never, results: "17" as never })).toEqual({ surface: "explore" });
  });
  it("ignores a page drawn twice, and says where it came from", () => {
    const { events, track } = collect("demo");
    for (let i = 0; i < 3; i++) track("detail_viewed", { surface: "plan", category: "food", plan: "7" });
    track("detail_viewed", { surface: "plan", category: "food", plan: "8" });
    expect(events.map(({ id, mode }) => [id, mode])).toEqual([["v-1", "demo"], ["v-2", "demo"]]);
  });
  it("puts counts in groups", () => expect([0, 1, 3, 4, 9, 10, 400].map(bucket)).toEqual(["0", "1-3", "1-3", "4-9", "4-9", "10+", "10+"]));
});
