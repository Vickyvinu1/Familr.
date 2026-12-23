import type { PlanDetails, VenueStatus } from "./details";
import type { FoodChoice, FoodTags } from "./food";
import type { Opening } from "./opening";
import type { MyPlace, PlaceCommand } from "./places";
import type { Guide, Invitation, PersonaId, PracticeCommand } from "./practice-types";
import type { Tip, TipCommand } from "./tips";
import type { TasteCommand } from "./tastes";
import type { Social, SocialCommand } from "./social-types";
import type { Want } from "./wants";

export const LOCALITIES = {
  hsr: "HSR Layout",
  indiranagar: "Indiranagar",
  koramangala: "Koramangala",
  jayanagar: "Jayanagar",
  whitefield: "Whitefield",
} as const;
export type Locality = keyof typeof LOCALITIES;

export const INTERESTS = {
  badminton: "Badminton",
  food: "Familiar food",
  walks: "Walks and parks",
  games: "Board games",
} as const;
export type Interest = keyof typeof INTERESTS;

export const COMPANY = {
  alone: "On my own",
  small: "A small group",
  any: "Either is fine",
} as const;
export type Company = keyof typeof COMPANY;

export const BUDGETS = {
  any: "No limit",
  free: "Free only",
  "200": "Up to ₹200",
  "500": "Up to ₹500",
} as const;
export type Budget = keyof typeof BUDGETS;

export const AVAILABILITY = {
  any: "Any time",
  weekends: "Weekends",
  evenings: "Weekday evenings",
} as const;
export type Availability = keyof typeof AVAILABILITY;

export type Preferences = {
  /** Any of these will do. Empty means anything. */
  interests: Interest[];
  /** What someone hopes for more broadly, which not every activity can answer */
  wants: Want[];
  locality: Locality | null;
  company: Company;
  budget: Budget;
  availability: Availability;
  /** Private. Never put in an address, an event or an AI request. */
  food: FoodChoice;
};
export const NO_PREFERENCES: Preferences = {
  interests: [], wants: [], locality: null, company: "any", budget: "any", availability: "any", food: { mode: null, cuisines: [], diets: [] },
};

/** Money is whole rupees. `amount` is a guide when the venue is paid directly. */
export type Cost =
  | { kind: "free" }
  | { kind: "share"; amount: number }
  | { kind: "venue"; amount: number }
  /** What a verified creator charges. Nobody else can set one. */
  | { kind: "price"; amount: number };

export type Stage = {
  id: string;
  title: string;
  /** YYYY-MM-DD in Bengaluru */
  date: string;
  /** HH:MM, 24-hour */
  start: string;
  end: string;
  venue: string;
  cost: Cost;
  capacity: number;
  /** Places held by other people */
  taken: number;
  /** Missing on plans from before hosts were asked */
  venueStatus?: VenueStatus;
};

export type Plan = {
  id: string;
  title: string;
  summary: string;
  interest: Interest;
  locality: Locality;
  format: "open-plan" | "community" | "paid";
  hostId: string;
  /** Empty when the host hasn’t said */
  goodFor: string;
  bring: string;
  details?: PlanDetails;
  cancellation: string;
  /** Other people taking part */
  attendeeIds: string[];
  stages: [Stage, ...Stage[]];
  /** The host called it off, and you had a place or were waiting */
  cancelled?: boolean;
  /** Only this circle can see it */
  circleId?: string;
  /** Free places left on a paid experience */
  freePlaces?: number;
};

/** Drawings for outings that don’t look like their activity’s usual one. */
export type OutingScene = "coffee" | "thali" | "wall" | "puzzle";

export type Outing = {
  id: string;
  scene?: OutingScene;
  title: string;
  summary: string;
  interest: Interest;
  locality: Locality;
  bestFrom: string;
  bestTo: string;
  minutes: number;
  cost: Cost;
  goodFor: string;
  tip: string;
  opening?: Opening;
  food?: FoodTags;
  /** Somewhere real. The demo’s places are made up, so they have none. */
  place?: Place;
};

export type Place = {
  address: string;
  /** As the source words it */
  hours: string;
  /** Weekday it’s closed, 0 for Sunday */
  closedOn: number | null;
  source: { name: string; url: string };
  checkedOn: string;
};

export type Person = { id: string; name: string; note: string };

export type StageStatus = "waitlisted" | "offered" | "confirmed" | "attended" | "cancelled";

export type Slot = "saturday-morning" | "sunday-morning" | "weekday-evening";
export type DemandEntry = { interest: Interest; locality: Locality; slot: Slot };

export type Reconnection = { mutualIds: string[]; skipped: boolean };

/** What there is to find and who is taking part. The demo has fixed content, the live app loads it. */
export type Content = {
  /** Plans by other hosts */
  plans: Plan[];
  outings: Outing[];
  people: Record<string, Person>;
  /** Requests from everyone else. No count means fewer than 3. */
  requests: Array<DemandEntry & { count: number | null }>;
  /** How far ahead Explore looks */
  daysAhead: number;
};

export type State = Content & {
  version: 1;
  /** Today in Bengaluru, or in the demo */
  today: string;
  /** HH:MM */
  time: string;
  member: { name: string } | null;
  /** Signed in with this email. The demo has no accounts. */
  account?: { email: string } | null;
  /** What someone told us they’re looking for */
  preferences: Preferences;
  /** The latest search on Explore, when it differs. It never changes the preferences by itself. */
  search?: Preferences | null;
  /** Being shown around, once someone has asked for it */
  guide?: Guide | null;
  /** Who someone is practising as. Never set in the live version’s own records. */
  practice?: PersonaId | null;
  /** From AI members, in practice only */
  invitations?: Invitation[];
  /** Prompts on Home someone has put away */
  dismissed?: string[];
  saved: string[];
  stages: Record<string, StageStatus>;
  /** Places other people gave up, by stage */
  released: Record<string, number>;
  demand: DemandEntry[];
  published: Plan[];
  reconnections: Record<string, Reconnection>;
  social: Social;
  /** When an offered place moves on, by stage. The demo’s offers wait. */
  offerEnds: Record<string, string>;
  /** Dates each independent outing was done */
  visits: Record<string, string[]>;
  /** Found on the map and kept by the member */
  myPlaces: MyPlace[];
  /** Places recommended to the member’s circles, theirs included, newest first */
  tips: Tip[];
  /** Short notes about their taste that the member agreed to keep */
  tastes: string[];
};

export type StageDraft = {
  title: string;
  date: string;
  start: string;
  end: string;
  venue: string;
  cost: Cost;
  capacity: number;
  venueStatus?: VenueStatus;
};

/** What someone was looking at when they chose to join */
export type Seen = { stageId: string; date: string; start: string; cost: Cost };

export type PlanDraft = {
  title: string;
  interest: Interest;
  locality: Locality;
  format: Plan["format"];
  stages: [StageDraft, ...StageDraft[]];
  circleId?: string;
  freePlaces?: number;
  /** Published once for each week, up to four */
  weeks?: number;
  details?: PlanDetails;
  /** The plan this one repeats. Only used to count repeats. */
  repeats?: string;
};

export type Command =
  | PracticeCommand
  | SocialCommand
  | PlaceCommand
  | TipCommand
  | TasteCommand
  | { type: "register"; name: string; adult: boolean }
  | { type: "set-preferences"; preferences: Preferences }
  | { type: "set-search"; preferences: Preferences }
  | { type: "dismiss"; key: string }
  | { type: "toggle-saved"; id: string }
  | { type: "join-waitlist"; stageId: string }
  | { type: "leave-waitlist"; stageId: string }
  | { type: "confirm"; stageIds: string[]; free?: boolean; seen?: Seen[] }
  | { type: "cancel-place"; stageId: string }
  | { type: "register-demand"; entry: DemandEntry }
  | { type: "publish"; draft: PlanDraft }
  | { type: "cancel-plan"; planId: string }
  | { type: "reconnect"; planId: string; personIds: string[] }
  | { type: "skip-reconnect"; planId: string }
  | { type: "log-visit"; outingId: string }
  | { type: "demo-release-place"; stageId: string }
  | { type: "demo-advance" };

export type Failure = { field?: string; message: string };
export type Result = { ok: true; state: State } | { ok: false; error: Failure };
