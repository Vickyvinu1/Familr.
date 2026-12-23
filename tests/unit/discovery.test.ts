import { describe, expect, it } from "vitest";
import { initialState, OUTINGS } from "@/lib/demo/catalogue";
import { demandTotals } from "@/lib/domain/demand";
import { explainFit, search } from "@/lib/domain/fit";
import { findPlan } from "@/lib/domain/selectors";
import { formatRange, formatTime, nextWeekday } from "@/lib/domain/time";
import { transition } from "@/lib/domain/transition";
import { NO_PREFERENCES, type Preferences } from "@/lib/domain/types";

const prefs = (over: Partial<Preferences> = {}): Preferences => ({
  ...NO_PREFERENCES, ...over,
});
const state = initialState();

describe("search", () => {
  it("shows this week only, soonest first", () => {
    const { plans } = search(state, prefs());
    expect(plans).toHaveLength(7);
    expect(plans[0]!.id).toBe("saturday-badminton-1");
  });
  it("treats interest, budget and area as limits, and keeps other areas apart", () => {
    const { plans, elsewhere } = search(state, prefs({ interests: ["badminton"], locality: "indiranagar" }));
    expect(plans.map((plan) => plan.id)).toEqual(["weeknight-doubles-1"]);
    expect(elsewhere.plans.map((plan) => plan.id)).toEqual(["saturday-badminton-1", "easy-badminton-1"]);
    expect(search(state, prefs({ budget: "free" })).plans.every((plan) => plan.stages[0].cost.kind === "free")).toBe(true);
  });
  it("leaves group plans out for someone going alone", () => {
    const found = search(state, prefs({ company: "alone" }));
    expect(found.plans).toEqual([]);
    expect(found.outings.length).toBeGreaterThan(0);
  });
  it("keeps large groups out of a small-group search", () => {
    const ids = search(state, prefs({ company: "small" })).plans.map((plan) => plan.id);
    expect(ids).not.toContain("family-games-1");
    expect(ids).toContain("sunday-dosa-1");
  });
  it("can find nothing", () => {
    expect(search(state, prefs({ interests: ["badminton"], budget: "free" }))).toEqual({ plans: [], outings: [], alone: [], unconfirmed: [], elsewhere: { plans: [], outings: [], alone: [] } });
  });
});

describe("explainFit", () => {
  const badminton = findPlan(state, "saturday-badminton-1")!;
  it("only gives reasons the person supplied", () => {
    expect(explainFit(state, prefs(), badminton).suits).toEqual([]);
  });
  it("gives reasons and trade-offs", () => {
    const fit = explainFit(state, prefs({ interests: ["badminton"], locality: "hsr", company: "small", budget: "200" }), badminton);
    expect(fit.suits).toEqual([
      "It’s badminton, which you asked for.",
      "It’s in HSR Layout, the area you chose.",
      "Up to 6 people, so it stays small.",
      "₹200 is within your budget.",
    ]);
    expect(fit.consider).toContain("Badminton is full right now. You can join the waitlist.");
  });
  it("is honest about distance and cost added by optional parts", () => {
    const fit = explainFit(state, prefs({ locality: "whitefield", budget: "200" }), badminton);
    expect(fit.consider).toContain("It’s in HSR Layout, not Whitefield. Check the travel time first.");
    expect(fit.consider).toContain("Adding breakfast takes it over your budget.");
  });
  it("works for independent outings", () => {
    const lap = OUTINGS.find((outing) => outing.id === "lake-lap")!;
    expect(explainFit(state, prefs({ company: "alone" }), lap).suits).toContain("You can go alone, whenever it’s open.");
  });
});

describe("demand", () => {
  it("shows totals, hides small numbers and counts the member once", () => {
    const registered = transition(state, { type: "register", name: "Asha", adult: true });
    if (!registered.ok) throw new Error();
    const entry = { interest: "badminton", locality: "hsr", slot: "saturday-morning" } as const;
    let next = registered.state;
    for (let i = 0; i < 2; i++) {
      const result = transition(next, { type: "register-demand", entry });
      if (!result.ok) throw new Error();
      next = result.state;
    }
    const totals = demandTotals(next);
    expect(totals[0]).toEqual({ ...entry, label: "6 people" });
    expect(totals.at(-1)).toMatchObject({ locality: "whitefield", label: "Fewer than 3 people" });
    expect(JSON.stringify(totals)).not.toContain("Asha");
  });
});

describe("time", () => {
  it("formats times and ranges", () => {
    expect(formatTime("09:15")).toBe("9:15\u00a0am");
    expect(formatRange("08:00", "09:00")).toBe("8–9\u00a0am");
    expect(formatRange("11:00", "13:00")).toBe("11\u00a0am–1\u00a0pm");
    expect(formatTime("00:05")).toBe("12:05\u00a0am");
  });
  it("finds the next weekday strictly after a date", () => {
    expect(nextWeekday("2027-01-09", 6)).toBe("2027-01-16");
    expect(nextWeekday("2027-01-11", 6)).toBe("2027-01-16");
  });
});
