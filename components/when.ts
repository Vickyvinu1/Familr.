import { formatShortDate, formatTime } from "@/lib/domain/time";
import { toLocal } from "@/lib/live/read";

/** The demo stores days, the live app stores instants. */
export function formatWhen(when: string): string {
  if (when.length === 10) return formatShortDate(when);
  const { date, time } = toLocal(when);
  return `${formatShortDate(date)}, ${formatTime(time)}`;
}
export const formatMoment = (instant: string) => {
  const { date, time } = toLocal(instant);
  return `${formatTime(time)} on ${formatShortDate(date)}`;
};
