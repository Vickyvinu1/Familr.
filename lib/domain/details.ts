import type { Cuisine } from "./food";
import type { Interest } from "./types";

/** What a host can add so that someone new can judge a plan. Everything is optional, and a gap is shown as a gap. */
export type PlanDetails = {
  level?: string;
  bring?: string;
  landmark?: string;
  firstTimers?: boolean;
  access?: string;
  cuisine?: Cuisine;
};

/** Skill for a game, pace for a walk. A meal needs neither. */
export const LEVELS: Record<Interest, { label: string; options: Record<string, string> } | null> = {
  badminton: { label: "Skill level", options: { new: "New or rusty", mixed: "Mixed levels", regular: "Regular players" } },
  walks: { label: "Pace", options: { gentle: "Gentle, with stops", steady: "Steady, at talking pace", brisk: "Brisk" } },
  games: { label: "Experience", options: { taught: "Rules taught as you go", some: "Some experience helps" } },
  food: null,
};
export const levelText = (interest: Interest, details?: PlanDetails): string | undefined => LEVELS[interest]?.options[details?.level ?? ""];

export const VENUE_STATUS = {
  booked: "Booked",
  open: "Public place, no booking needed",
  unconfirmed: "Not confirmed yet",
} as const;
export type VenueStatus = keyof typeof VENUE_STATUS;

const HOME = /\b(flat|apartment|apt|house|door|room)\s*(no\b|number|#|\d)|\bmy (home|place|house|flat|apartment)\b/i;
/** Catches the usual ways of writing a home address. The form also says to choose somewhere public. */
export const looksPrivate = (text: string) => HOME.test(text);

/** Keeps what was filled in, trimmed */
export function tidyDetails(details: PlanDetails = {}): PlanDetails {
  return Object.fromEntries(
    Object.entries(details).map(([key, value]) => [key, typeof value === "string" ? value.trim() : value]).filter(([, value]) => value !== "" && value !== undefined && value !== null),
  );
}
