import { describe, expect, it } from "vitest";
import { initialState, OUTINGS } from "@/lib/demo/catalogue";
import { demandForm, override } from "@/lib/domain/demand";
import { factLine, countText, runningTotal, search, waysToWiden } from "@/lib/domain/fit";
import { foodFit } from "@/lib/domain/food";
import { findPlan } from "@/lib/domain/selectors";
import { transition } from "@/lib/domain/transition";
import { NO_PREFERENCES, type Command, type Preferences, type State } from "@/lib/domain/types";
import { destination, interestsFor, routesFor, toggleWant, wantsIn } from "@/lib/domain/wants";
import { parseOwn } from "@/lib/live/store";
import { exploreHref, readPreferences, repairPreferences } from "@/lib/preferences";
import { parseState } from "@/lib/store/store";

const prefs = (over: Partial<Preferences> = {}): Preferences => ({ ...NO_PREFERENCES, ...over });
const state = initialState();
const run = (from: State, command: Command): State => { const result = transition(from, command); if (!result.ok) throw new Error(result.error.message); return result.state; };
const query = (href: string) => new URLSearchParams(href.split("?")[1]);

describe("a precise search", () => {
  const search200 = prefs({ interests: ["badminton"], locality: "hsr", company: "small", budget: "200" });
  it("counts only HSR for badminton in HSR, small and under ₹200", () => {
    const found = search(state, search200);
    expect(found.plans.map(({ id }) => id)).toEqual(["saturday-badminton-1", "easy-badminton-1"]);
    expect(found.outings).toEqual([]);
    expect([...found.plans, ...found.alone, ...found.unconfirmed].every(({ locality }) => locality === "hsr")).toBe(true);
    expect(countText(state, found)).toBe("1 with other people and 1 with a waitlist");
  });
  it("keeps every other limit when it looks further away", () => {
    const { elsewhere } = search(state, search200);
    // Indiranagar’s doubles cost ₹250
    expect(elsewhere.plans).toEqual([]);
    expect(search(state, { ...search200, budget: "500" }).elsewhere.plans.map(({ id }) => id)).toEqual(["weeknight-doubles-1"]);
  });
  it("never relaxes going alone", () => {
    const found = search(state, prefs({ company: "alone", locality: "hsr" }));
    expect([...found.plans, ...found.elsewhere.plans]).toEqual([]);
  });
  it("brings everything back for anywhere", () => {
    expect(search(state, { ...search200, locality: null, budget: "any" }).plans).toHaveLength(3);
  });
  it("puts the deciding facts in one line", () => {
    expect(factLine(state, findPlan(state, "easy-badminton-1")!)).toBe("HSR Layout · ₹150 · two places left");
    expect(factLine(state, findPlan(state, "saturday-badminton-1")!)).toBe("HSR Layout · ₹200 · full, waitlist open");
  });
  it("respects free time", () => {
    const evenings = search(state, prefs({ availability: "evenings" })).plans.map(({ id }) => id);
    expect(evenings).toEqual(["weeknight-doubles-1"]);
    expect(search(state, prefs({ availability: "weekends" })).plans).toHaveLength(6);
  });
  it("offers only changes that find something", () => {
    const ways = waysToWiden(state, prefs({ interests: ["badminton"], locality: "whitefield", budget: "free" }));
    expect(ways).toEqual([]);
    expect(waysToWiden(state, prefs({ interests: ["badminton"], budget: "free" })).map(({ key }) => key)).toEqual(["budget"]);
  });
});

describe("the total", () => {
  const [game, chai] = findPlan(state, "easy-badminton-1")!.stages;
  it("warns when chai takes it over, and says what it is without", () => {
    const both = runningTotal([game, chai!], prefs({ budget: "200" }));
    expect(both).toMatchObject({ amount: 230, text: "about ₹230" });
    expect(both.warning).toContain("₹30 more than the ₹200 you set");
    expect(both.warning).toContain("Without chai it’s ₹150");
    expect(runningTotal([game], prefs({ budget: "200" }))).toMatchObject({ text: "₹150", warning: null });
  });
});

describe("the request to hosts", () => {
  const badminton = prefs({ interests: ["badminton"], locality: "hsr" });
  const food = prefs({ interests: ["food"], locality: "jayanagar" });
  it("follows the search until someone changes it", () => {
    expect(demandForm(badminton, {}).entry).toMatchObject({ interest: "badminton", locality: "hsr" });
    expect(demandForm(food, {}).entry).toMatchObject({ interest: "food", locality: "jayanagar" });
  });
  it("keeps a chosen time while the rest follows", () => {
    const own = override(badminton, "slot", "weekday-evening");
    expect(demandForm(food, own)).toEqual({ entry: { interest: "food", locality: "jayanagar", slot: "weekday-evening" }, differs: null });
  });
  it("keeps a chosen area, and says so once the search moves on", () => {
    const own = override(badminton, "locality", "koramangala");
    expect(demandForm(badminton, own).differs).toBeNull();
    expect(demandForm({ ...badminton, budget: "200" }, own)).toMatchObject({ entry: { locality: "koramangala" }, differs: null });
    expect(demandForm(food, own)).toMatchObject({ entry: { interest: "food", locality: "koramangala" }, differs: "Jayanagar" });
  });
  it("asks when it doesn’t know", () => {
    expect(demandForm(prefs(), {}).entry).toMatchObject({ interest: null, locality: null });
    expect(demandForm(prefs({ interests: ["food", "walks"] }), {}).entry.interest).toBeNull();
  });
});

describe("what someone is looking for", () => {
  it("goes through a link and back, without the food", () => {
    const choice = prefs({ interests: ["badminton", "food"], wants: ["help"], locality: "hsr", company: "small", budget: "200", availability: "weekends", food: { mode: "home", cuisines: ["rajasthani"], diets: ["jain"] } });
    const href = exploreHref(choice);
    expect(href).not.toMatch(/rajasthani|jain|home/);
    expect(readPreferences(query(href), choice)).toEqual(choice);
    expect(readPreferences(query(href))?.food).toEqual(NO_PREFERENCES.food);
  });
  it("still opens old links and old profiles", () => {
    const old = { interest: "badminton", locality: "hsr", company: "small", budget: "200" };
    const now = prefs({ interests: ["badminton"], locality: "hsr", company: "small", budget: "200" });
    expect(readPreferences(new URLSearchParams("interest=badminton&area=hsr&with=small&budget=200"))).toEqual(now);
    expect(repairPreferences(old)).toEqual(now);
    expect(repairPreferences({ ...old, interest: null })).toMatchObject({ interests: [] });
    expect(parseOwn("interest=badminton&area=hsr&with=small&budget=200").preferences).toEqual(now);
    const { plans: _p, outings: _o, people: _e, requests: _r, daysAhead: _d, search: _s, dismissed: _x, ...rest } = state;
    expect(parseState(JSON.stringify({ ...rest, preferences: old }))?.preferences).toEqual(now);
  });
  it("ignores anything it doesn’t know", () => {
    expect(readPreferences(new URLSearchParams("interest=polo,toString&for=x"))).toBeNull();
    expect(repairPreferences({ interests: ["walks", "walks", 4], food: { diets: ["vegan", "x"] } })).toEqual(prefs({ interests: ["walks"], food: { mode: null, cuisines: [], diets: ["vegan"] } }));
  });
  it("lets a search differ from the usual choices without replacing them", () => {
    const usual = run(state, { type: "set-preferences", preferences: prefs({ interests: ["walks", "food"], locality: "hsr" }) });
    const searched = run(usual, { type: "set-search", preferences: prefs({ interests: ["badminton"] }) });
    expect(searched.preferences).toEqual(usual.preferences);
    expect(searched.search?.interests).toEqual(["badminton"]);
  });
  it("turns hopes into activities only where there are some", () => {
    expect(interestsFor(["sport", "people", "help", "food"])).toEqual(["badminton", "food"]);
    const both = toggleWant(toggleWant(prefs(), "sport"), "people");
    expect(wantsIn(both)).toEqual(["sport", "people"]);
    expect(toggleWant(both, "sport")).toMatchObject({ interests: [], wants: ["people"] });
    expect(wantsIn(prefs({ interests: ["walks"] }))).toEqual(["outdoors"]);
  });
  it("sends someone who only wants help straight to it", () => {
    expect(destination(toggleWant(prefs(), "help"))).toBe("/buddy");
    expect(destination(toggleWant(toggleWant(prefs(), "help"), "sport"))).toBe("/explore?interest=badminton&for=help,sport");
    const communities = new Set(state.social.communities.map(({ id }) => `/community/${id}`));
    for (const { href } of routesFor(state, prefs({ wants: ["help", "hobbies", "local", "new"], interests: ["games"] }))) if (href.startsWith("/community")) expect(communities).toContain(href);
  });
});

describe("food", () => {
  const ask = (food: Partial<Preferences["food"]>, over: Partial<Preferences> = {}) => prefs({ interests: ["food"], company: "alone", budget: "200", food: { mode: null, cuisines: [], diets: [], ...food }, ...over });
  const ids = (items: Array<{ id: string }>) => items.map(({ id }) => id);
  it("finds familiar Rajasthani food under ₹200, and nothing that only might be", () => {
    const found = search(state, ask({ mode: "home", cuisines: ["rajasthani"], diets: ["vegetarian"] }));
    expect(ids(found.outings)).toEqual(["rajasthani-plate"]);
    expect(ids(found.unconfirmed)).toEqual(["home-thali"]);
  });
  it("is honest when there’s none nearby, and offers a dosa only as a labelled change", () => {
    const wish = ask({ mode: "home", cuisines: ["rajasthani"] }, { locality: "hsr" });
    const found = search(state, wish);
    expect(found.outings).toEqual([]);
    expect(ids(found.elsewhere.outings)).toEqual(["rajasthani-plate"]);
    const local = waysToWiden(state, wish).find(({ key }) => key === "local")!;
    expect(ids(search(state, { ...wish, ...local.change }).outings)).toEqual(["corner-dosa"]);
  });
  it("changes what’s shown with the mode, and keeps the budget and the diet", () => {
    const local = search(state, ask({ mode: "local", diets: ["vegetarian"] }));
    expect(ids(local.outings)).toEqual(["standing-coffee", "corner-dosa"]);
    const mix = search(state, ask({ mode: "mix", cuisines: ["rajasthani"], diets: ["vegetarian"] }));
    expect(ids(mix.outings)).toEqual(["standing-coffee", "rajasthani-plate", "corner-dosa"]);
    for (const { cost } of mix.outings) expect(cost.kind === "free" ? 0 : cost.amount).toBeLessThanOrEqual(200);
  });
  it("treats a diet nobody has confirmed as unknown, never as a match", () => {
    for (const item of OUTINGS.filter(({ interest }) => interest === "food")) expect(foodFit(item, { mode: null, cuisines: [], diets: ["jain"] })).toBe(item.food?.diets?.jain ? "match" : "unconfirmed");
    const { outings, unconfirmed } = search(state, ask({ diets: ["vegetarian"] }));
    expect(ids(outings)).not.toContain("home-thali");
    expect(ids([...outings, ...unconfirmed])).not.toContain("two-coast-meals");
  });
  it("never drops a diet to find more", () => {
    const wish = ask({ cuisines: ["bengali"], diets: ["vegetarian"] });
    for (const { change } of waysToWiden(state, wish)) expect({ ...wish, ...change }.food.diets).toEqual(["vegetarian"]);
  });
  it("only touches food", () => {
    expect(search(state, prefs({ food: { mode: "home", cuisines: ["rajasthani"], diets: ["jain"] } })).plans.some(({ interest }) => interest === "badminton")).toBe(true);
  });
});
