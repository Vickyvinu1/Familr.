import { describe, expect, it, vi } from "vitest";
import { seatsLeft, stageIsPast } from "@/lib/domain/selectors";
import type { Preferences } from "@/lib/domain/types";
import { toInstant, toLocal, toState, type Rows } from "@/lib/live/read";
import { readable, tooMany, unsent } from "@/lib/live/store";

const NOW = Date.parse("2027-01-09T04:00:00Z"); // 9:30 am in Bengaluru
const preferences: Preferences = { interest: null, locality: null, company: "any", budget: "any" };

const stage = (id: number, start: string, end: string, left = 1): Rows["plans"][number]["stages"][number] => ({
  id, position: id, title: `Part ${id}`, starts_at: toInstant("2027-01-09", start), ends_at: toInstant("2027-01-09", end),
  venue: "Demo", capacity: 4, places_left: left, cost_kind: "free", amount_rupees: 0,
});
const plan = (over: Partial<Rows["plans"][number]> = {}): Rows["plans"][number] => ({
  id: 7, host_id: "host", title: "Demo plan", summary: "", interest: "walks", locality: "hsr", format: "open-plan", cancelled_at: null, circle_id: null, free_places_left: 0,
  stages: [stage(2, "10:00", "11:00"), stage(1, "08:00", "09:00")], ...over,
});
const rows = (over: Partial<Rows> = {}): Rows => ({
  account: { id: "me", email: "demo@example.test" }, profile: { first_name: "Asha" }, plans: [plan()], outings: [], places: [], saved: [],
  visits: [], demand: [], totals: [], hosts: [{ id: "host", first_name: "Meera" }], people: [], reconnections: [], social: {}, ...over,
});
const place = (stage_id: number, status: Rows["places"][number]["status"], offer_expires_at: string | null = null) => ({ stage_id, status, offer_expires_at, stages: { plan_id: 7 } });
const state = (over: Partial<Rows> = {}) => toState(rows(over), preferences, NOW);

describe("live state", () => {
  it("uses Bengaluru time, also across midnight", () => {
    expect(toLocal("2027-01-08T20:00:00Z")).toEqual({ date: "2027-01-09", time: "01:30" });
    expect(toLocal(toInstant("2027-01-09", "08:15"))).toEqual({ date: "2027-01-09", time: "08:15" });
  });
  it("puts parts in order and knows which are over", () => {
    const now = state();
    const [first, second] = now.plans[0]!.stages;
    expect(first.id).toBe("1");
    expect([stageIsPast(now, first), stageIsPast(now, second!)]).toEqual([true, false]);
  });
  it("turns a finished place into attendance and drops an unanswered wait", () => {
    expect(state({ places: [place(1, "confirmed"), place(2, "confirmed")] }).stages).toEqual({ 1: "attended", 2: "confirmed" });
    expect(state({ places: [place(1, "waitlisted")] }).stages).toEqual({});
  });
  it("counts places the same way for someone who holds one", () => {
    const full = plan({ stages: [stage(2, "10:00", "11:00", 0)] });
    const seats = (over: Partial<Rows>) => { const now = state({ plans: [full], ...over }); return seatsLeft(now, now.plans[0]!.stages[0]); };
    expect(seats({})).toBe(0);
    expect(seats({ places: [place(2, "confirmed")] })).toBe(0);
    expect(seats({ places: [place(2, "waitlisted")] })).toBe(0);
    expect(seats({ places: [place(2, "offered", toInstant("2027-01-09", "09:50"))] })).toBe(1);
  });
  it("hides a host’s own cancelled plan, and shows it to people who had a place", () => {
    const cancelled = plan({ cancelled_at: "2027-01-08T00:00:00Z" });
    expect(state({ plans: [{ ...cancelled, host_id: "me" }] }).published).toEqual([]);
    expect(state({ plans: [cancelled], places: [place(2, "confirmed")] }).plans[0]?.cancelled).toBe(true);
  });
  it("keeps a guest’s missing parts empty and knows people met in circles", () => {
    expect(state().social).toMatchObject({ circles: [], messages: {}, staff: false });
    const circle = { id: "3", name: "Demo", planId: null, status: "joined" as const, challengeOn: null, members: [{ id: "dev", name: "Dev", status: "joined" as const }] };
    expect(state({ social: { circles: [circle] } }).people.dev?.name).toBe("Dev");
  });
  it("marks a plan as private to a circle, and counts free places only on paid ones", () => {
    expect(state({ plans: [plan({ circle_id: 3 })] }).plans[0]).toMatchObject({ circleId: "3" });
    expect(state({ plans: [plan({ format: "paid", free_places_left: 2 })] }).plans[0]?.freePlaces).toBe(2);
    expect(state().plans[0]).not.toHaveProperty("freePlaces");
  });
  it("tells a short wait from the hourly email limit", () => {
    expect(tooMany("For security purposes, you can only request this after 43 seconds.")).toContain("43 seconds");
    expect(tooMany("email rate limit exceeded")).toContain("Try again in an hour");
  });

  it("blames the address only when the address is the problem", () => {
    expect(unsent({ status: 500, code: "unexpected_failure", message: "Error sending magic link email" })).toContain("can’t send emails right now");
    expect(unsent({ status: 400, code: "email_address_invalid", message: "" })).toContain("Check the address");
    expect(unsent({ status: 429, message: "email rate limit exceeded" })).toContain("Try again in an hour");
    expect(unsent({ status: 0, message: "Failed to fetch" })).not.toContain("address");
  });
  it("shows the database’s own refusals and nothing technical", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(readable({ code: "P0001", message: "Badminton is full." })).toBe("Badminton is full.");
    expect(readable({ code: "23505", message: "duplicate key value" })).not.toContain("duplicate");
    expect(readable({ code: "42501", message: "permission denied" })).toBe("Sign in again to continue.");
  });
});
