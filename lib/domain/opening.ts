import { addDays, formatRange, formatShortDate, weekdayOf } from "./time";
import type { Availability, Outing, State } from "./types";

/** Opening and closing time, as HH:MM. "24:00" is the end of the day. */
export type Hours = [open: string, close: string];
export type Opening = {
  /** Seven days from Sunday. An empty day is closed. Null when nobody has published the hours. */
  week: Hours[][] | null;
  /** One-off changes, which win over the usual week */
  exceptions?: Array<{ date: string; hours: Hours[]; note?: string }>;
};
export type DayStatus = { status: "open"; hours: Hours[]; note?: string } | { status: "closed"; note?: string } | { status: "unknown" };

type Venue = Pick<Outing, "opening" | "place">;
const NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const list = new Intl.ListFormat("en-IN");
export const CHECK_HOURS = "Check hours before going";

const from = (hours: Hours[], note?: string): DayStatus => (hours.length ? { status: "open", hours, ...(note ? { note } : {}) } : { status: "closed", ...(note ? { note } : {}) });

/** The one rule for whether somewhere is open on a day in Bengaluru. Cards, details, date pickers and suggestions all ask here. */
export function dayStatus({ opening, place }: Venue, date: string): DayStatus {
  const change = opening?.exceptions?.find((each) => each.date === date);
  if (change) return from(change.hours, change.note);
  const day = weekdayOf(date);
  if (opening?.week) return from(opening.week[day] ?? []);
  return place?.closedOn === day ? { status: "closed" } : { status: "unknown" };
}

/** Not known to be shut. For today, there has to be some of the day left. */
export function canGo(venue: Venue, date: string, now: Pick<State, "today" | "time">): boolean {
  const day = dayStatus(venue, date);
  if (day.status === "closed" || date < now.today) return false;
  return day.status === "unknown" || date > now.today || day.hours.some(([, close]) => close > now.time);
}

export function nextOpenDay(venue: Venue, now: Pick<State, "today" | "time">, start = now.today): string | null {
  for (let day = 0; day <= 28; day++) {
    const date = addDays(start, day);
    if (date > addDays(now.today, 28)) return null;
    if (canGo(venue, date, now)) return date;
  }
  return null;
}

/** For a card: which days, without claiming anything about right now */
export function openDays({ opening, place }: Venue): string {
  const shut = opening?.week ? opening.week.flatMap((hours, day) => (hours.length ? [] : [day])) : place?.closedOn === null || place?.closedOn === undefined ? [] : [place.closedOn];
  if (!opening?.week) return shut.length ? `Closed on ${NAMES[shut[0]!]}s. ${CHECK_HOURS}` : CHECK_HOURS;
  if (!shut.length) return "Any day";
  if (shut.length <= 2) return `Any day except ${list.format(shut.map((day) => NAMES[day]!))}`;
  return list.format(opening.week.flatMap((hours, day) => (hours.length ? [`${NAMES[day]}s`] : [])));
}

const hoursText = (hours: Hours[]) => (hours[0]![0] === "00:00" && hours[0]![1] === "24:00" ? "all day" : list.format(hours.map(([open, close]) => formatRange(open, close))));

/** What the listed hours say about one day */
export function dayText(venue: Venue, date: string): string {
  const day = dayStatus(venue, date);
  if (day.status === "unknown") return `We don’t have hours for ${formatShortDate(date)}. ${CHECK_HOURS}.`;
  const why = day.note ? ` (${day.note})` : "";
  return day.status === "closed" ? `Listed as closed on ${formatShortDate(date)}${why}.` : `Listed as open ${hoursText(day.hours)} on ${formatShortDate(date)}${why}.`;
}

/** Could someone with this much free time go at all? Unknown hours aren’t a no. */
export function fitsAvailability(venue: Venue, availability: Availability): boolean {
  const week = venue.opening?.week;
  if (availability === "any" || !week) return true;
  if (availability === "weekends") return week[0]!.length + week[6]!.length > 0;
  return week.slice(1, 6).some((hours) => hours.some(([, close]) => close > "18:30"));
}
