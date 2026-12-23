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

export type Preferences = {
  interest: Interest | null;
  locality: Locality | null;
  company: Company;
  budget: Budget;
};

/** Money is whole rupees. `amount` is a guide when the venue is paid directly. */
export type Cost =
  | { kind: "free" }
  | { kind: "share"; amount: number }
  | { kind: "venue"; amount: number };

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
};

export type Plan = {
  id: string;
  title: string;
  summary: string;
  interest: Interest;
  locality: Locality;
  format: "open-plan" | "community";
  hostId: string;
  goodFor: string;
  bring: string;
  cancellation: string;
  /** Other people taking part */
  attendeeIds: string[];
  stages: [Stage, ...Stage[]];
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
};

export type Person = { id: string; name: string; note: string };

export type StageStatus = "waitlisted" | "offered" | "confirmed" | "attended" | "cancelled";

export type Slot = "saturday-morning" | "sunday-morning" | "weekday-evening";
export type DemandEntry = { interest: Interest; locality: Locality; slot: Slot };

export type Reconnection = { mutualIds: string[]; skipped: boolean };

export type State = {
  version: 1;
  /** Today, in the demo */
  today: string;
  member: { name: string } | null;
  preferences: Preferences;
  saved: string[];
  stages: Record<string, StageStatus>;
  /** Places other people gave up, by stage */
  released: Record<string, number>;
  demand: DemandEntry[];
  published: Plan[];
  reconnections: Record<string, Reconnection>;
  circle: "none" | "joined" | "declined";
  /** Dates each independent outing was done */
  visits: Record<string, string[]>;
};

export type StageDraft = {
  title: string;
  date: string;
  start: string;
  end: string;
  venue: string;
  cost: Cost;
  capacity: number;
};

export type PlanDraft = {
  title: string;
  interest: Interest;
  locality: Locality;
  format: Plan["format"];
  stages: [StageDraft, ...StageDraft[]];
};

export type Command =
  | { type: "register"; name: string; adult: boolean }
  | { type: "set-preferences"; preferences: Preferences }
  | { type: "toggle-saved"; id: string }
  | { type: "join-waitlist"; stageId: string }
  | { type: "leave-waitlist"; stageId: string }
  | { type: "confirm"; stageIds: string[] }
  | { type: "cancel-place"; stageId: string }
  | { type: "register-demand"; entry: DemandEntry }
  | { type: "publish"; draft: PlanDraft }
  | { type: "cancel-plan"; planId: string }
  | { type: "reconnect"; planId: string; personIds: string[] }
  | { type: "skip-reconnect"; planId: string }
  | { type: "answer-circle"; join: boolean }
  | { type: "log-visit"; outingId: string }
  | { type: "demo-release-place"; stageId: string }
  | { type: "demo-advance" };

export type Failure = { field?: string; message: string };
export type Result = { ok: true; state: State } | { ok: false; error: Failure };
