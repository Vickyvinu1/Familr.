import { describe, expect, it } from "vitest";
import { initialState, OUTINGS } from "@/lib/demo/catalogue";
import { forMood, nextActions } from "@/lib/domain/next";
import { transition } from "@/lib/domain/transition";
import { NO_PREFERENCES, type Command, type Preferences, type State } from "@/lib/domain/types";

const guest = initialState();
const member = (over: Partial<State> = {}): State => ({ ...guest, member: { name: "Asha" }, ...over });
const run = (from: State, ...commands: Command[]): State => commands.reduce((state, command) => { const result = transition(state, command); if (!result.ok) throw new Error(result.error.message); return result.state; }, from);
const looking = (over: Partial<Preferences>): Preferences => ({ ...NO_PREFERENCES, ...over });
const lead = (state: State) => nextActions(state).lead;
const later = (state: State, today: string) => ({ ...state, today });

describe("what Home puts first", () => {
  it("offers a guest one match with its facts, and a way to get help", () => {
    const { lead: first, more } = nextActions({ ...guest, preferences: looking({ interests: ["badminton"], locality: "hsr", budget: "200" }) });
    expect(first).toMatchObject({ kind: "match", key: "match-easy-badminton-1" });
    expect(first.text).toContain("HSR Layout · ₹150 · two places left");
    expect(more.map(({ kind }) => kind)).toContain("help");
    expect(more.length).toBeLessThanOrEqual(2);
  });
  it("puts what’s coming first, with whatever could follow it", () => {
    const joined = run(member(), { type: "confirm", stageIds: ["easy-badminton-1-game".replace("-1-game", "-game-1")] });
    const { lead: first, more } = nextActions(joined);
    expect(first).toMatchObject({ kind: "upcoming", href: "/plans/easy-badminton-1" });
    expect(more[0]).toMatchObject({ kind: "related", title: "Stay for chai?" });
    expect(more[0]!.text).toContain("It adds about ₹80");
    // Nobody is added to anything by being asked
    expect(joined.stages["easy-badminton-chai-1"]).toBeUndefined();
    expect(nextActions(run(joined, { type: "dismiss", key: more[0]!.key })).more.map(({ kind }) => kind)).not.toContain("related");
  });
  it("puts an offer before everything, and the one that ends first before the others", () => {
    const state = member({
      today: "2027-01-08", time: "10:00",
      stages: { "saturday-badminton-game-1": "offered", "weeknight-doubles-game-1": "offered", "lake-walk-loop-1": "confirmed" },
      offerEnds: { "saturday-badminton-game-1": "2027-01-08T12:00:00+05:30", "weeknight-doubles-game-1": "2027-01-08T11:00:00+05:30" },
    });
    const { lead: first, more } = nextActions(state);
    expect(first).toMatchObject({ kind: "change", key: "offer-weeknight-doubles-game-1", deadline: "2027-01-08T11:00:00+05:30" });
    expect(more.map(({ kind }) => kind)).toEqual(["change", "upcoming"]);
  });
  it("lets an offer go once it has run out", () => {
    const state = member({ today: "2027-01-08", time: "10:00", stages: { "saturday-badminton-game-1": "offered" }, offerEnds: { "saturday-badminton-game-1": "2027-01-08T09:59:00+05:30" } });
    const { lead: first, more } = nextActions(state);
    expect([first, ...more].some(({ kind }) => kind === "change")).toBe(false);
  });
  it("says a plan is off before showing the next one", () => {
    const plans = guest.plans.map((plan) => (plan.id === "lake-walk-1" ? { ...plan, cancelled: true as const } : plan));
    const state = member({ plans, stages: { "lake-walk-loop-1": "confirmed", "weeknight-doubles-game-1": "confirmed" } });
    expect(lead(state)).toMatchObject({ kind: "change", key: "cancelled-lake-walk-1" });
    expect(lead(run(state, { type: "dismiss", key: "cancelled-lake-walk-1" }))).toMatchObject({ kind: "upcoming", href: "/plans/weeknight-doubles-1" });
  });
  it("flags a day that has become a closed one, and moves nothing", () => {
    const state = member();
    state.social = { ...state.social, intentions: [{ outingId: "puzzle-table", date: "2027-01-16" }] };
    const first = lead(state);
    expect(first).toMatchObject({ kind: "change", href: "/plans/puzzle-table" });
    expect(first.text).toMatch(/closed for a private event.*17 Jan/);
    expect(state.social.intentions[0]!.date).toBe("2027-01-16");
  });
  it("asks about something just over, then offers it again", () => {
    const been = later(run(member(), { type: "confirm", stageIds: ["saturday-badminton-breakfast-1"] }, { type: "demo-advance" }), "2027-01-11");
    expect(lead(been)).toMatchObject({ kind: "recent", link: "Answer or skip" });
    const answered = run(been, { type: "skip-reconnect", planId: "saturday-badminton-1" });
    // The same game next week, not a copy to host
    expect(lead(answered)).toMatchObject({ kind: "recent", link: "Do this again", href: "/plans/saturday-badminton-2" });
    expect(Object.values(answered.stages)).not.toContain("confirmed");
  });
  it("welcomes someone back who goes alone with the place they liked", () => {
    const state = member({ today: "2027-02-10", visits: { "lake-lap": ["2027-01-09", "2027-01-16"] }, preferences: looking({ company: "alone" }) });
    const { lead: first, more } = nextActions(state);
    expect(first).toMatchObject({ kind: "returning", href: "/plans/lake-lap" });
    for (const each of [first, ...more]) expect(each.item && "stages" in each.item).toBeFalsy();
  });
  it("is honest when there’s nothing, and says what would help", () => {
    const { lead: first, more } = nextActions({ ...guest, plans: [], outings: OUTINGS, preferences: looking({ interests: ["badminton"], budget: "free" }) });
    expect(first).toMatchObject({ kind: "none", href: "/explore#ask-hosts" });
    expect(more.map(({ href }) => href)).toContain("/buddy");
    expect(more).toHaveLength(2);
  });
  it("never asks for the same page twice", () => {
    for (const state of [guest, member(), run(member(), { type: "confirm", stageIds: ["lake-walk-loop-1"] })]) {
      const { lead: first, more } = nextActions(state);
      const pages = [first, ...more].filter(({ kind }) => kind !== "related").map(({ href }) => href);
      expect(new Set(pages).size).toBe(pages.length);
    }
  });
  it("shows a guest nothing about being anywhere", () => {
    expect(JSON.stringify(nextActions(guest))).not.toMatch(/You went|How was|You’ve been/);
  });
});

describe("how today feels", () => {
  it("answers each, within the limits already set", () => {
    const state = { ...guest, preferences: looking({ locality: "hsr", budget: "200" }) };
    expect(forMood(state, "quiet").item).not.toHaveProperty("stages");
    expect(forMood(state, "company").item).toHaveProperty("stages");
    // It offers something else than what’s already on the page
    const first = forMood(state, "company").item!.id;
    expect(forMood({ ...state, preferences: looking({}) }, "company", new Set([first])).item?.id).not.toBe(first);
    expect(forMood(state, "help").href).toBe("/buddy");
    for (const mood of ["quiet", "company", "activity"] as const) expect(forMood(state, mood).item?.locality ?? "hsr").toBe("hsr");
  });
  it("keeps someone who goes alone alone when they want something active", () => {
    expect(forMood({ ...guest, preferences: looking({ company: "alone" }) }, "activity").item).not.toHaveProperty("stages");
  });
});
