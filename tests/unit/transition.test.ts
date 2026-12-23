import { describe, expect, it } from "vitest";
import { initialState } from "@/lib/demo/catalogue";
import { connections, findPlan, isPast, seatsLeft } from "@/lib/domain/selectors";
import { transition } from "@/lib/domain/transition";
import type { Command, PlanDraft, State } from "@/lib/domain/types";

const GAME = "saturday-badminton-1-game";
const game = "saturday-badminton-game-1";
const breakfast = "saturday-badminton-breakfast-1";
const plan = "saturday-badminton-1";
const doubles = "weeknight-doubles-game-1";

function run(state: State, ...commands: Command[]): State {
  return commands.reduce((current, command) => {
    const result = transition(current, command);
    if (!result.ok) throw new Error(`${command.type}: ${result.error.message}`);
    return result.state;
  }, state);
}
const fails = (state: State, command: Command) => {
  const result = transition(state, command);
  if (result.ok) throw new Error(`${command.type} should have failed`);
  return result.error;
};
const register: Command = { type: "register", name: "Asha", adult: true };
const member = () => run(initialState(), register);
const attended = () =>
  run(member(), { type: "confirm", stageIds: [breakfast] }, { type: "demo-advance" });

const draft = (over: Partial<PlanDraft> = {}): PlanDraft => ({
  title: "Another Saturday game",
  interest: "badminton",
  locality: "hsr",
  format: "open-plan",
  stages: [
    {
      title: "Badminton",
      date: "2027-01-09",
      start: "08:00",
      end: "09:00",
      venue: "Demo hall",
      cost: { kind: "share", amount: 200 },
      capacity: 6,
    },
  ],
  ...over,
});

describe("registration", () => {
  it("needs a name and an adult", () => {
    expect(fails(initialState(), { type: "register", name: "  ", adult: true }).field).toBe("name");
    expect(fails(initialState(), { type: "register", name: "Asha", adult: false }).field).toBe("adult");
  });
  it("trims the name", () => {
    expect(run(initialState(), { type: "register", name: " Asha ", adult: true }).member?.name).toBe("Asha");
  });
  it.each<Command>([
    { type: "toggle-saved", id: plan },
    { type: "join-waitlist", stageId: game },
    { type: "confirm", stageIds: [breakfast] },
    { type: "register-demand", entry: { interest: "food", locality: "hsr", slot: "sunday-morning" } },
    { type: "publish", draft: draft() },
    { type: "log-visit", outingId: "lake-lap" },
  ])("guests cannot $type", (command) => {
    expect(fails(initialState(), command).message).toMatch(/first name/i);
  });
});

describe("waitlist", () => {
  it("does not create a booking", () => {
    const state = run(member(), { type: "join-waitlist", stageId: game });
    expect(state.stages).toEqual({ [game]: "waitlisted" });
    expect(run(state, { type: "demo-advance" }).stages[game]).toBeUndefined();
  });
  it("is only for full stages", () => {
    expect(fails(member(), { type: "join-waitlist", stageId: breakfast }).message).toMatch(/places left/i);
  });
  it("is unchanged by joining twice", () => {
    const once = run(member(), { type: "join-waitlist", stageId: game });
    expect(run(once, { type: "join-waitlist", stageId: game })).toEqual(once);
  });
  it("can be left", () => {
    const state = run(member(), { type: "join-waitlist", stageId: game }, { type: "leave-waitlist", stageId: game });
    expect(state.stages[game]).toBeUndefined();
  });
  it("offers a place that still needs confirming", () => {
    const offered = run(
      member(),
      { type: "join-waitlist", stageId: game },
      { type: "demo-release-place", stageId: game },
    );
    expect(offered.stages[game]).toBe("offered");
    expect(run(offered, { type: "demo-advance" }).stages[game]).toBeUndefined();
    expect(run(offered, { type: "confirm", stageIds: [game] }).stages[game]).toBe("confirmed");
  });
});

describe("letting an offer go", () => {
  it("passes the place on, so it isn’t open to this person again", () => {
    const offered = run(member(), { type: "join-waitlist", stageId: game }, { type: "demo-release-place", stageId: game });
    const declined = run(offered, { type: "leave-waitlist", stageId: game });
    expect(seatsLeft(declined, findPlan(declined, plan)!.stages[0])).toBe(0);
    expect(fails(declined, { type: "confirm", stageIds: [game] }).message).toMatch(/full/i);
  });
});

describe("stages", () => {
  it("are joined separately", () => {
    expect(run(member(), { type: "confirm", stageIds: [breakfast] }).stages).toEqual({ [breakfast]: "confirmed" });
  });
  it("refuse a full stage and change nothing else", () => {
    const state = member();
    expect(fails(state, { type: "confirm", stageIds: [breakfast, game] }).message).toMatch(/full/i);
    expect(state.stages).toEqual({});
  });
  it("need at least one choice", () => {
    expect(fails(member(), { type: "confirm", stageIds: [] }).message).toMatch(/choose/i);
  });
  it("count the last place once", () => {
    const state = run(member(), { type: "confirm", stageIds: [doubles] });
    const found = findPlan(state, "weeknight-doubles-1")!;
    expect(seatsLeft(state, found.stages[0])).toBe(0);
    expect(run(state, { type: "confirm", stageIds: [doubles] })).toEqual(state);
  });
  it("free the place when cancelled, and can be rejoined", () => {
    const state = run(
      member(),
      { type: "confirm", stageIds: [doubles] },
      { type: "cancel-place", stageId: doubles },
    );
    expect(state.stages[doubles]).toBe("cancelled");
    expect(seatsLeft(state, findPlan(state, "weeknight-doubles-1")!.stages[0])).toBe(1);
    expect(run(state, { type: "confirm", stageIds: [doubles] }).stages[doubles]).toBe("confirmed");
  });
  it("cannot be joined once over, or if unknown", () => {
    const later = run(member(), { type: "demo-advance" });
    expect(fails(later, { type: "confirm", stageIds: [breakfast] }).message).toMatch(/over/i);
    expect(fails(member(), { type: "confirm", stageIds: [GAME] }).message).toMatch(/find/i);
  });
});

describe("the demo clock", () => {
  it("moves to each Monday and stops", () => {
    let state = member();
    const days = ["2027-01-11", "2027-01-18", "2027-01-25", "2027-02-01"];
    for (const day of days) {
      state = run(state, { type: "demo-advance" });
      expect(state.today).toBe(day);
    }
    expect(fails(state, { type: "demo-advance" }).message).toMatch(/end of the demo/i);
  });
  it("turns only confirmed places into attendance, and leaves later ones alone", () => {
    const state = run(member(), { type: "confirm", stageIds: [breakfast, doubles] }, { type: "demo-advance" });
    expect(state.stages).toEqual({ [breakfast]: "attended", [doubles]: "confirmed" });
    expect(isPast(state, findPlan(state, plan)!)).toBe(true);
  });
});

describe("reconnection", () => {
  it("is only for people who attended", () => {
    expect(fails(member(), { type: "reconnect", planId: plan, personIds: ["arjun"] }).message).toMatch(/took part/i);
  });
  it("reveals mutual choices and keeps the rest private", () => {
    const state = run(attended(), { type: "reconnect", planId: plan, personIds: ["arjun", "farah"] });
    expect(state.reconnections[plan]).toEqual({ mutualIds: ["arjun"], skipped: false });
    expect(connections(state).map((person) => person.id)).toEqual(["arjun"]);
    expect(JSON.stringify(state.reconnections)).not.toContain("farah");
  });
  it("ignores people who were not there", () => {
    expect(fails(attended(), { type: "reconnect", planId: plan, personIds: ["joseph"] }).message).toMatch(/took part/i);
  });
  it("can be skipped, and is answered once", () => {
    const state = run(attended(), { type: "skip-reconnect", planId: plan });
    expect(connections(state)).toEqual([]);
    expect(fails(state, { type: "reconnect", planId: plan, personIds: ["arjun"] }).message).toMatch(/already/i);
  });
});

describe("circle", () => {
  it("needs a mutual connection", () => {
    expect(fails(attended(), { type: "answer-circle", planId: plan, join: true }).message).toMatch(/connection/i);
  });
  it("can be joined or declined without touching anything else", () => {
    const state = run(attended(), { type: "reconnect", planId: plan, personIds: ["arjun"] });
    const joined = run(state, { type: "answer-circle", planId: plan, join: true });
    expect(joined.social.circles).toMatchObject([{ planId: plan, status: "joined", members: [{ id: "arjun" }] }]);
    expect(run(state, { type: "answer-circle", planId: plan, join: false })).toEqual({ ...state, social: { ...state.social, circlesDeclined: [plan] } });
  });
});

describe("hosting", () => {
  it("publishes once and gives the host a place in every part", () => {
    const state = run(member(), { type: "publish", draft: draft() });
    const [published] = state.published;
    expect(published).toMatchObject({ title: "Another Saturday game", hostId: "you", attendeeIds: [] });
    expect(state.stages[published!.stages[0].id]).toBe("confirmed");
    expect(seatsLeft(state, published!.stages[0])).toBe(5);
    expect(fails(state, { type: "publish", draft: draft() }).message).toMatch(/already/i);
  });
  const stage = draft().stages[0];
  it.each([
    ["title", { title: " " }],
    ["stages.0.end", { stages: [{ ...stage, end: "08:00" }] }],
    ["stages.0.date", { stages: [{ ...stage, date: "2027-01-06" }] }],
    ["stages.0.date", { stages: [{ ...stage, date: "2027-03-01" }] }],
    ["stages.0.date", { stages: [{ ...stage, date: "" }] }],
    ["stages.0.start", { stages: [{ ...stage, start: "" }] }],
    ["stages.0.venue", { stages: [{ ...stage, venue: "" }] }],
    ["stages.0.capacity", { stages: [{ ...stage, capacity: 1 }] }],
    ["stages.0.capacity", { stages: [{ ...stage, capacity: Number.NaN }] }],
    ["stages.0.cost", { stages: [{ ...stage, cost: { kind: "share", amount: 5000 } }] }],
    ["stages.1.start", { stages: [stage, { ...stage, title: "Breakfast", start: "08:30", end: "09:30" }] }],
  ] as Array<[string, Partial<PlanDraft>]>)("points at %s when it is wrong", (field, over) => {
    expect(fails(member(), { type: "publish", draft: draft(over) }).field).toBe(field);
  });
  it("lets the host cancel, and tells their own booking", () => {
    const state = run(member(), { type: "publish", draft: draft() });
    const id = state.published[0]!.id;
    const cancelled = run(state, { type: "cancel-plan", planId: id });
    expect(cancelled.published).toEqual([]);
    expect(Object.values(cancelled.stages)).toEqual([]);
    expect(fails(state, { type: "cancel-plan", planId: plan }).message).toMatch(/your own/i);
  });
});

describe("independent outings", () => {
  it("count once a day and build a routine", () => {
    const once = run(member(), { type: "log-visit", outingId: "lake-lap" });
    expect(run(once, { type: "log-visit", outingId: "lake-lap" })).toEqual(once);
    const twice = run(once, { type: "demo-advance" }, { type: "log-visit", outingId: "lake-lap" });
    expect(twice.visits["lake-lap"]).toHaveLength(2);
  });
});
