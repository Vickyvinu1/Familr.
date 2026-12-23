import { describe, expect, it } from "vitest";
import { initialState } from "@/lib/demo/catalogue";
import { looksPrivate } from "@/lib/domain/details";
import { transition } from "@/lib/domain/transition";
import type { State } from "@/lib/domain/types";
import { createStore, parseState } from "@/lib/store/store";
import { blankForm, breakfastAfter, repeatForm, toDraft, type PlanForm } from "@/lib/plan-form";

const member: State = { ...initialState(), member: { name: "Asha" } };
const base = blankForm(member.today);
const form: PlanForm = {
  ...base, title: "Beginner doubles", first: { ...base.first, venue: "Demo hall, front desk", venueStatus: "booked", costKind: "share", amount: "150" }, second: { ...breakfastAfter(base.first), title: "Chai", end: "10:00", venue: "Demo stall", amount: "80" },
  details: { level: "new", bring: " Non-marking shoes ", landmark: "The notice board", firstTimers: "yes", access: "Ground floor", cuisine: "" },
};
const publish = (from: PlanForm, state = member) => transition(state, { type: "publish", draft: toDraft(from) });

describe("what a host tells first-timers", () => {
  it("survives publishing, saving and loading", () => {
    const published = publish(form);
    if (!published.ok) throw new Error(published.error.message);
    const plan = published.state.published[0]!;
    expect(plan).toMatchObject({ bring: "Non-marking shoes", goodFor: "", details: { level: "new", landmark: "The notice board", firstTimers: true, access: "Ground floor" } });
    expect(plan.stages.map(({ venueStatus }) => venueStatus)).toEqual(["booked", undefined]);
    const saved = new Map<string, string>();
    const store = createStore(() => ({ getItem: (key) => saved.get(key) ?? null, setItem: (key, value) => void saved.set(key, value), removeItem: (key) => void saved.delete(key) }));
    store.dispatch({ type: "register", name: "Asha", adult: true });
    store.dispatch({ type: "publish", draft: toDraft(form) });
    expect(parseState([...saved.values()][0]!)?.published[0]).toEqual({ ...plan });
  });
  it("leaves gaps as gaps", () => {
    const result = publish({ ...form, details: base.details, first: { ...form.first, venueStatus: "" } });
    if (!result.ok) throw new Error();
    expect(result.state.published[0]).toMatchObject({ bring: "", goodFor: "", details: {} });
    expect(JSON.stringify(result.state.published[0])).not.toMatch(/Agree the details|Anyone who/);
  });
  it.each(["Flat 402, Demo Towers", "my place in HSR", "House no. 12, 4th Cross", "Apartment 3B"])("won’t publish a home address: %s", (venue) => {
    expect(looksPrivate(venue)).toBe(true);
    const result = publish({ ...form, first: { ...form.first, venue } });
    expect(result.ok ? "" : result.error.field).toBe("stages.0.venue");
    expect(publish({ ...form, details: { ...form.details, landmark: venue } }).ok).toBe(false);
  });
  it.each(["The main gate, near the ticket window", "Coffee House, 2nd floor", "Demo sports hall, court 4", "Third Wave, opposite the park"])("lets public places through: %s", (venue) => expect(looksPrivate(venue)).toBe(false));
  it("carries into a repeat, except the old booking", () => {
    const again = repeatForm(member.today, member.plans.find(({ id }) => id === "saturday-badminton-1")!);
    expect(again).toMatchObject({ repeats: "saturday-badminton-1", details: { level: "new", firstTimers: "yes" }, first: { venueStatus: "" } });
    expect(toDraft(again)).toMatchObject({ repeats: "saturday-badminton-1" });
  });
});
