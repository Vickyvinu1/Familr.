import { describe, expect, it } from "vitest";
import { initialState, OUTINGS } from "@/lib/demo/catalogue";
import { canGo, CHECK_HOURS, dayStatus, dayText, fitsAvailability, nextOpenDay, openDays } from "@/lib/domain/opening";
import { findOuting } from "@/lib/domain/selectors";
import { transition } from "@/lib/domain/transition";
import type { Outing, State } from "@/lib/domain/types";
import { suggestWeek } from "@/lib/domain/week";
import { toLocal } from "@/lib/live/read";

const outing = (id: string) => OUTINGS.find((each) => each.id === id)!;
const coffee = outing("standing-coffee"); // Tuesday to Sunday
const puzzle = outing("puzzle-table"); // closed once, on Sat 16 Jan
const wall = outing("wall-practice"); // nobody has published its hours
const member = (over: Partial<State> = {}): State => ({ ...initialState(), member: { name: "Asha" }, ...over });

describe("opening hours", () => {
  it("knows the weekly closed day", () => {
    expect(dayStatus(coffee, "2027-01-11").status).toBe("closed");
    expect(dayStatus(coffee, "2027-01-12").status).toBe("open");
    expect(openDays(coffee)).toBe("Any day except Monday");
  });
  it("uses the day in Bengaluru when UTC is still on the day before", () => {
    // 7 pm on Sunday in UTC is half past midnight on Monday in Bengaluru
    const { date, time } = toLocal("2027-01-10T19:00:00Z");
    expect(date).toBe("2027-01-11");
    expect(canGo(coffee, date, { today: date, time })).toBe(false);
    expect(nextOpenDay(coffee, { today: date, time })).toBe("2027-01-12");
  });
  it("lets a one-off closure win over the usual hours", () => {
    expect(dayStatus(puzzle, "2027-01-09").status).toBe("open");
    expect(dayText(puzzle, "2027-01-16")).toMatch(/^Listed as closed on .*16 Jan.* \(closed for a private event\)\.$/);
    expect(nextOpenDay(puzzle, { today: "2027-01-07", time: "00:00" }, "2027-01-16")).toBe("2027-01-17");
  });
  it("lets a one-off opening win too", () => {
    const special = { ...coffee, opening: { ...coffee.opening!, exceptions: [{ date: "2027-01-11", hours: [["08:00", "10:00"] as [string, string]] }] } };
    expect(dayStatus(special, "2027-01-11").status).toBe("open");
  });
  it("never claims to know unknown hours", () => {
    expect(openDays(wall)).toBe(CHECK_HOURS);
    expect(dayText(wall, "2027-01-09")).toContain(CHECK_HOURS);
    for (const item of OUTINGS) expect(`${openDays(item)} ${dayText(item, "2027-01-09")}`).not.toMatch(/open now/i);
  });
  it("doesn’t send anyone somewhere that has closed for today", () => {
    expect(canGo(coffee, "2027-01-12", { today: "2027-01-12", time: "19:30" })).toBe(true);
    expect(canGo(coffee, "2027-01-12", { today: "2027-01-12", time: "20:30" })).toBe(false);
  });
  it("matches free time against the hours, and gives unknown hours the benefit of the doubt", () => {
    const morning = { opening: { week: Array.from({ length: 7 }, () => [["07:00", "11:00"] as [string, string]]) } };
    expect(fitsAvailability(morning, "evenings")).toBe(false);
    expect(fitsAvailability(coffee, "evenings")).toBe(true);
    expect(fitsAvailability(wall, "evenings")).toBe(true);
  });
  it("still reads places that only list a closed weekday", () => {
    const place: Outing["place"] = { address: "Demo", hours: "8 am to 9 pm", closedOn: 1, source: { name: "Demo", url: "https://example.test" }, checkedOn: "2027-01-01" };
    const old = { place };
    expect(dayStatus(old, "2027-01-11").status).toBe("closed");
    expect(dayStatus(old, "2027-01-12").status).toBe("unknown");
    expect(openDays(old)).toBe(`Closed on Mondays. ${CHECK_HOURS}`);
  });
});

describe("planning around them", () => {
  it("never suggests a closed day, on any day of the demo", () => {
    const only = OUTINGS.filter(({ id }) => id === "standing-coffee");
    for (let day = 7; day <= 31; day++) {
      const today = `2027-01-${String(day).padStart(2, "0")}`;
      for (const each of suggestWeek(member({ today, outings: only }))) if (each.outing) expect(dayStatus(each.outing, each.date).status).not.toBe("closed");
    }
  });
  it("refuses a closed day in the date picker too", () => {
    const result = transition(member(), { type: "plan-outing", outingId: "standing-coffee", date: "2027-01-11" });
    expect(result.ok ? "" : result.error.message).toContain("Choose another day");
    expect(transition(member(), { type: "plan-outing", outingId: "standing-coffee", date: "2027-01-12" }).ok).toBe(true);
    expect(findOuting(member(), "standing-coffee")).toBeDefined();
  });
});
