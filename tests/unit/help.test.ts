import { describe, expect, it, vi } from "vitest";
import type { Ask } from "@/lib/ai/gemini";
import { createHelper, parseHelpRequest, readHelp, schemaFor, type HelpRequest } from "@/lib/ai/help";
import { initialState } from "@/lib/demo/catalogue";
import { advise, candidates } from "@/lib/domain/companion";
import {
  againBrief, arrange, changeBrief, changesIn, clash, dayBrief, dayIn, fitBrief, fitting, fixedOn, habits, helpFor, HELP_KINDS, ownHelp, peopleBrief, realChanges, startBrief,
} from "@/lib/domain/help";
import { spendLimit } from "@/lib/domain/limits";
import { findOuting, findPlan } from "@/lib/domain/selectors";
import type { State } from "@/lib/domain/types";

const SATURDAY = "2027-01-09";
const state = (over: Partial<State> = {}): State => ({ ...initialState(), member: { name: "Asha" }, ...over });
/** A month in: two breakfasts, one walk alone each week, and two people who’d meet again */
const settled = (over: Partial<State> = {}) => state({
  today: "2027-01-19", stages: { "sunday-dosa-table-1": "attended", "sunday-dosa-table-2": "attended", "lake-walk-loop-1": "attended" },
  visits: { "lake-lap": ["2027-01-08", "2027-01-15"], "corner-dosa": ["2027-01-12"] },
  reconnections: { "sunday-dosa-1": { mutualIds: ["joseph"], skipped: false }, "lake-walk-1": { mutualIds: ["tara"], skipped: false } }, ...over,
});

describe("level 1, conversational search", () => {
  it.each([
    ["Find something peaceful under ₹300", 300], ["dinner for less than Rs. 1,500", 1500], ["₹200 or less", 200], ["150 rupees max", 150], ["things for free", 0],
    ["under ₹500, actually under ₹200", 200], ["back in under 30 minutes", null], ["I’m free on Saturday", null], ["within 2 km", null], ["up to 4 people", null], ["quiet", null],
  ])("reads the limit in “%s”", (text, limit) => expect(spendLimit(text)).toBe(limit));
  it("never offers anything over the limit, with or without AI", () => {
    const text = "Find something peaceful under ₹300";
    expect(candidates(state(), text).map(({ id }) => id)).not.toContain("plan-block-printing-1");
    const { reply, directions } = advise(state(), text);
    expect(reply).toContain("for ₹300 or less");
    expect(directions[0]?.id).toBe("plan-lake-walk-1");
  });
});

describe("level 2, why something suits someone", () => {
  it("brings choices and history, and leaves out what someone eats", () => {
    const eats = { mode: "home" as const, cuisines: ["rajasthani" as const], diets: ["vegetarian" as const] };
    const brief = fitBrief(settled({ preferences: { ...state().preferences, locality: "hsr", budget: "200", food: eats } }), findPlan(state(), "lake-walk-3")!);
    expect(brief.about.join(" ")).toContain("They have gone out alone for walks and parks twice.");
    expect(brief.about.join(" ")).toContain("the area you chose");
    expect(brief.about.join(" ")).toContain("they’d like to meet again will be there");
    expect(JSON.stringify(fitBrief(settled({ preferences: { ...state().preferences, food: eats } }), findOuting(state(), "rajasthani-plate")!).about)).not.toMatch(/vegetarian|food fits|asked for/i);
    expect(JSON.stringify(brief)).not.toMatch(/Tara|Imran|Nila/);
  });
});

describe("level 3, a day around what’s planned", () => {
  const busy = state({ stages: { "saturday-badminton-game-1": "confirmed" } });
  it("keeps commitments, and leaves time to travel", () => {
    expect(fixedOn(busy, SATURDAY).map(({ start }) => start)).toEqual(["08:00"]);
    const brief = dayBrief(busy, SATURDAY);
    expect(brief.about.join(" ")).toContain("Already planned: Saturday badminton for beginners: Badminton, 8–9");
    const plan = arrange(busy, SATURDAY, brief, brief.options.map(({ id }) => id));
    const all = [...fixedOn(busy, SATURDAY), ...plan.map(({ slot }) => slot)];
    expect(plan.length).toBeGreaterThan(1);
    all.forEach((a, i) => all.slice(i + 1).forEach((b) => expect(clash(a, b)).toBe(false)));
  });
  it("moves a place to a free time, and leaves out a closed one", () => {
    // The lake is best from 6:30, but on Saturday the game is from 8 to 9 in the same area
    expect(dayBrief(busy, SATURDAY).options.find(({ id }) => id === "lake-lap")?.slot).toMatchObject({ start: "06:30", end: "07:15" });
    expect(dayBrief(state(), "2027-01-11").options.map(({ id }) => id)).not.toContain("standing-coffee");
    expect(dayBrief(state({ today: SATURDAY, time: "20:00" }), SATURDAY).options).toEqual([]);
  });
  it("keeps to a limit in the request, and to chosen company", () => {
    expect(dayBrief(state(), SATURDAY, "nothing over, just under ₹100").options.every(({ facts }) => !/₹(1[0-9]{2}|[2-9][0-9]{2})/.test(facts))).toBe(true);
    expect(dayBrief(state({ preferences: { ...state().preferences, company: "alone" } }), SATURDAY).options.every(({ facts }) => facts.startsWith("On their own"))).toBe(true);
  });
  it.each([["Plan my Saturday around existing commitments", SATURDAY], ["plan the weekend", SATURDAY], ["plan tomorrow", "2027-01-08"], ["plan my day", null]])("reads the day in “%s”", (text, date) => {
    expect(helpFor(text) ?? "day").toBe("day");
    expect(dayIn(text, "2027-01-07")).toBe(date);
  });
});

describe("level 4, what’s worth repeating", () => {
  it("puts what someone goes back to first, with a day that’s open", () => {
    const { options } = againBrief(settled());
    expect(options.map(({ id }) => id)).toEqual(["sunday-dosa-2", "lake-lap", "lake-walk-1", "corner-dosa"]);
    expect(options[1]?.facts).toContain("Been twice, last on Fri, 15 Jan. Usually on a Friday.");
    expect(options[1]?.act?.command).toEqual({ type: "plan-outing", outingId: "lake-lap", date: "2027-01-22" });
    expect(options[0]?.href).toBe("/plans/sunday-dosa-3");
  });
  it("leaves out what’s already coming up, and says when there’s nothing", () => {
    const planned = settled();
    planned.social.intentions = [{ outingId: "lake-lap", date: "2027-01-22" }];
    expect(againBrief(planned).options.map(({ id }) => id)).not.toContain("lake-lap");
    expect(ownHelp(againBrief(state())).reply).toContain("nothing to repeat yet");
  });
});

describe("level 5, getting back in touch", () => {
  it("offers only mutual connections, and hides names from the AI", () => {
    const { options, about } = peopleBrief(settled());
    expect(options.map(({ id, title }) => [id, title])).toEqual([["person-1", "Joseph"], ["person-2", "Tara"]]);
    expect(options.every(({ shareTitle }) => !shareTitle)).toBe(true);
    expect(JSON.stringify([about, options.map(({ id, facts, draft }) => [id, facts, draft])])).not.toMatch(/Tara|Joseph|tara|joseph/);
  });
  it("leaves out someone blocked, someone they’re seeing soon and someone they’re already talking to", () => {
    const blocked = settled();
    blocked.social.blocked = [{ id: "tara", name: "Tara" }];
    expect(peopleBrief(blocked).options.map(({ title }) => title)).toEqual(["Joseph"]);
    expect(peopleBrief(settled({ stages: { ...settled().stages, "lake-walk-loop-3": "confirmed" } })).options.map(({ title }) => title)).toEqual(["Joseph"]);
    const talking = settled();
    talking.social.messages = { "direct-joseph": [{ id: "1", authorId: "you", author: "Asha", body: "Demo", at: "2027-01-18" }] };
    expect(peopleBrief(talking).options.map(({ title }) => title)).toEqual(["Tara"]);
  });
});

describe("level 6, what people want", () => {
  it("puts what nobody has planned first, and hides small groups", () => {
    const { options } = startBrief(state());
    expect(options.map(({ id }) => id)).toEqual(["food-indiranagar-sunday-morning", "games-whitefield-weekday-evening", "badminton-hsr-saturday-morning"]);
    expect(options[1]?.facts).toBe("Fewer than 3 people asked for it. Nobody has planned one.");
    expect(options[0]?.href).toBe("/create?interest=food&area=indiranagar&slot=sunday-morning");
  });
});

describe("level 7, when life changes", () => {
  it.each([
    ["I’m moving from HSR to Whitefield", { locality: "whitefield" }], ["I work evenings now", { availability: "weekends" }], ["I work weekends from next month", { availability: "evenings" }],
    ["Money is tight for a while", { budget: "200" }], ["I can spend up to ₹600", { budget: "500" }], ["I’d like more time to myself", { company: "alone" }], ["Nothing much", {}],
  ])("reads “%s”", (text, changes) => expect(changesIn(text)).toEqual(changes));
  it("says what still works, and offers only what fits", () => {
    const changes = realChanges(settled(), { locality: "whitefield", budget: "any" });
    expect(changes).toEqual({ locality: "whitefield" });
    expect(habits(settled(), changes)).toMatchObject([{ id: "lake-lap", keeps: false, reason: "It’s in HSR Layout." }]);
    expect(changeBrief(settled(), changes).options.map(({ id }) => id)).toEqual(["tree-walk"]);
    expect(fitting(settled(), changes, ["tree-walk", "home-thali"])).toEqual(["tree-walk"]);
  });
});

describe("plain words that ask for more than a search", () => {
  it.each([
    ["Help me reconnect with someone", "people"], ["What do people want around here?", "start"], ["My shifts have changed", "change"], ["What could I do again?", "again"],
    ["I just moved to Whitefield, what’s there?", null], ["games", null], ["I want to meet people", null], ["a quiet day by a lake", null],
  ])("“%s”", (text, kind) => expect(helpFor(text)).toBe(kind));
});

describe("what the AI may answer", () => {
  const request = (over: Partial<HelpRequest> = {}): HelpRequest => ({
    kind: "again", words: "", about: ["Today is Tuesday 19 January."], tastes: [], options: [{ id: "lake-lap", title: "One lap of the lake", facts: "Been twice. Free." }, { id: "demo-2", title: "Demo", facts: "₹150." }], ...over,
  });
  const pick = { id: "lake-lap", why: "You’ve been twice.", weigh: "It starts early.", draft: null };
  const said = (over: object = {}) => JSON.stringify({ reply: "Here’s one to repeat.", picks: [pick], ...over });

  it("keeps known options once, and drops invented ones, prices and links", () => {
    const bad = [{ ...pick, id: "lake-99" }, { ...pick, id: "demo-2", why: "Only ₹90." }, { ...pick, id: "demo-2", why: "See www.demo.example" }];
    expect(readHelp(said({ picks: [pick, pick, ...bad] }), request())).toEqual({ reply: "Here’s one to repeat.", picks: [pick], changes: {} });
    expect(readHelp(said({ reply: "It costs ₹999." }), request())).toBeNull();
  });
  it("writes a draft only for a message or a title, and no times for a day", () => {
    const draft = { ...pick, draft: "Fancy a lap of the lake?" };
    expect(readHelp(said({ picks: [draft] }), request())).toMatchObject({ picks: [{ draft: null }] });
    expect(readHelp(said({ picks: [draft] }), request({ kind: "people" }))).toMatchObject({ picks: [{ draft: draft.draft }] });
    expect(readHelp(said({ picks: [{ ...pick, why: "Go at 7 am." }] }), request({ kind: "day", words: "7 8 am" }))).toMatchObject({ picks: [] });
  });
  it("reads only changes that exist", () => {
    expect(readHelp(said({ changes: { locality: "whitefield", budget: "a lot", company: null, food: "vegan" } }), request({ kind: "change" }))).toMatchObject({ changes: { locality: "whitefield" } });
    expect(readHelp(said({ changes: { locality: "whitefield" } }), request())).toMatchObject({ changes: {} });
  });
  it("puts danger first, and sends no contact details", async () => {
    const ask = vi.fn<Ask>(async () => said());
    expect(await createHelper(ask)(request({ kind: "change", words: "I want to die" }))).toBe("call");
    expect(ask).not.toHaveBeenCalled();
    expect(readHelp(said({ reply: "Please call 112." }), request())).toBe("call");
    await createHelper(ask)(request({ words: "Ask demo@example.test" }));
    expect(JSON.stringify(ask.mock.calls)).not.toContain("demo@example.test");
  });
  it("gives nothing when the AI fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    for (const ask of [async () => null, async () => "no", async () => { throw new Error("429"); }] as Ask[]) expect(await createHelper(ask)(request())).toBeNull();
  });
  it("refuses a request it doesn’t know, and asks for every field", () => {
    expect(parseHelpRequest(request())).toEqual(request());
    for (const over of [{ kind: "book" }, { options: [] }, { words: "x".repeat(501) }, { about: "text" }, { tastes: Array(13).fill("Demo") }]) expect(parseHelpRequest({ ...request(), ...over })).toBeNull();
    for (const kind of HELP_KINDS) { const { properties, required } = schemaFor(kind); expect(required).toEqual(Object.keys(properties)); }
  });
});
