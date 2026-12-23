import { describe, expect, it } from "vitest";
import { initialState } from "@/lib/demo/catalogue";
import { ahead, joinedCount, keepsakes, milestones, nextDays, timesOut, totalOutings } from "@/lib/domain/progress";
import { transition } from "@/lib/domain/transition";
import type { Command, Outing, State } from "@/lib/domain/types";
import { sceneFor } from "@/lib/scenes";

const run = (state: State, ...commands: Command[]) => commands.reduce((current, command) => {
  const result = transition(current, command);
  if (!result.ok) throw new Error(result.error.message);
  return result.state;
}, state);
const member = () => run(initialState(), { type: "register", name: "Asha", adult: true });
const joined = () => run(member(), { type: "confirm", stageIds: ["saturday-badminton-breakfast-1"] });
const lake = (state: State) => state.today;

describe("what’s ahead", () => {
  it("puts plans with others and days alone in one list, soonest first", () => {
    const state = run(joined(), { type: "plan-outing", outingId: "lake-lap", date: lake(initialState()) });
    const items = ahead(state);
    expect(items.map(({ status }) => status)).toEqual(["alone", "confirmed"]);
    expect(nextDays(state)).toHaveLength(14);
    expect(nextDays(state)[0]!.items).toHaveLength(1);
  });
  it("is empty for someone new", () => {
    expect(ahead(member())).toEqual([]);
    expect(keepsakes(member())).toEqual([]);
    expect(timesOut(member())).toEqual([]);
  });
});

describe("what’s been", () => {
  it("remembers a first plan and moves the next arch along", () => {
    expect(milestones(member()).next).toBe(1);
    const state = run(joined(), { type: "demo-advance" });
    expect(joinedCount(state)).toBe(1);
    expect(milestones(state).next).toBe(5);
    expect(keepsakes(state)[0]!.fact).toBe("Your first plan with other people");
  });
  it("counts each visit alone, on one card for the place", () => {
    const state = { ...member(), visits: { "lake-lap": ["2027-01-01", "2027-01-04"] } };
    expect(keepsakes(state)).toMatchObject([{ date: "2027-01-04", times: 2, fact: "You’ve been twice" }]);
    expect(totalOutings(state)).toBe(2);
    expect(timesOut(state)).toEqual([{ interest: "walks", together: 0, alone: 2 }]);
  });
});

describe("pictures", () => {
  const plan = (title: string, interest: Outing["interest"], start = "09:00") => sceneFor({ id: "7", title, interest, stages: [{ start }] } as unknown as Parameters<typeof sceneFor>[0]);
  it("follows what the title says", () => {
    expect(plan("Biryani, compared", "food")).toBe("biryani");
    expect(plan("Beginners’ badminton", "badminton")).toBe("court-morning");
    expect(plan("Thursday evening lake loop", "walks", "18:30")).toBe("lake-evening");
  });
  it("doesn’t put a court on a games table", () => expect(plan("Board games for first-timers", "games")).not.toBe("court-morning"));
  it("stays the same for the same plan", () => expect(plan("Sunday morning", "walks")).toBe(plan("Sunday morning", "walks")));
});
