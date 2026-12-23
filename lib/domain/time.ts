const DAY = 86_400_000;

const toDate = (iso: string) => new Date(`${iso}T00:00:00Z`);

export function addDays(iso: string, days: number): string {
  return new Date(toDate(iso).getTime() + days * DAY).toISOString().slice(0, 10);
}

/** 0 is Sunday. A date is already a day in Bengaluru, so no time zone can shift it. */
export const weekdayOf = (iso: string) => toDate(iso).getUTCDay();

/** The first given weekday strictly after a date. 0 is Sunday. */
export function nextWeekday(iso: string, weekday: number): string {
  const gap = (weekday - toDate(iso).getUTCDay() + 7) % 7 || 7;
  return addDays(iso, gap);
}

/** The Monday that starts a date’s week */
export const mondayOf = (iso: string) => addDays(iso, -((toDate(iso).getUTCDay() + 6) % 7));

const longDate = new Intl.DateTimeFormat("en-IN", {
  weekday: "long",
  day: "numeric",
  month: "long",
  timeZone: "UTC",
});
const shortDate = new Intl.DateTimeFormat("en-IN", {
  weekday: "short",
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});

export const formatDate = (iso: string) => longDate.format(toDate(iso));
export const formatShortDate = (iso: string) => shortDate.format(toDate(iso));

export function formatTime(time: string): string {
  const [hours = 0, minutes = 0] = time.split(":").map(Number);
  const hour = hours % 12 || 12;
  return `${hour}${minutes ? `:${String(minutes).padStart(2, "0")}` : ""}\u00a0${hours < 12 ? "am" : "pm"}`;
}

export function formatRange(start: string, end: string): string {
  const [from, to] = [formatTime(start), formatTime(end)];
  const sameHalf = from.slice(-2) === to.slice(-2);
  return `${sameHalf ? from.slice(0, -3) : from}–${to}`;
}

/** Now, or a date and time in Bengaluru, as a moment that can be compared with the database’s */
export const instantOf = (date: string, time: string) => Date.parse(`${date}T${time}:00+05:30`);
export const minutesBetween = (start: string, end: string) => {
  const [from, to] = [start, end].map((time) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3)));
  return to! - from!;
};
