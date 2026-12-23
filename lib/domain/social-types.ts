import type { Interest, Locality, Slot } from "./types";

/** A date in the demo, an instant in the live app. `formatWhen` reads both. */
export type When = string;

export const POST_KINDS = {
  question: "Question",
  recommendation: "Recommendation",
  request: "Looking for help",
  appreciation: "Thank you",
} as const;
export type PostKind = keyof typeof POST_KINDS;

export const BUDDY_TOPICS = {
  everyday: "Everyday places near home",
  transport: "Getting around",
  food: "Food that tastes like home",
  "first-activity": "Going to a first activity",
  family: "Settling in with family",
  local: "A local question",
} as const;
export type BuddyTopic = keyof typeof BUDDY_TOPICS;

export const REPORT_REASONS = {
  unsafe: "I felt unsafe",
  harassment: "Unwanted or hurtful contact",
  selling: "Selling, or asking for money",
  false: "Not who or what it claims to be",
  other: "Something else",
} as const;
export type ReportReason = keyof typeof REPORT_REASONS;
export type ReportKind = "post" | "reply" | "message" | "plan" | "person";

export const MOTIVATIONS = {
  experiences: "New experiences",
  recognition: "Seeing how far I’ve come",
  impact: "Helping other people",
} as const;
export type Motivation = keyof typeof MOTIVATIONS;

export const CHALLENGES = {
  regular: { title: "Find a regular place", detail: "Go to the same place alone three times this month.", goal: 3 },
  together: { title: "Say yes twice", detail: "Take part in two plans this month.", goal: 2 },
  helpful: { title: "Help one person", detail: "Give one answer that someone marks as helpful this month.", goal: 1 },
} as const;
export type ChallengeId = keyof typeof CHALLENGES;

export type Named = { id: string; name: string };

export type Community = {
  id: string;
  name: string;
  about: string;
  /** Null covers the whole of settling in */
  interest: Interest | null;
  locality: Locality | null;
  /** Null when fewer than 3 */
  members: number | null;
  joined: boolean;
  /** Thank-yous this month, null when fewer than 3 */
  thanks: number | null;
};
export type Reply = { id: string; authorId: string; author: string; body: string; at: When; helpful: boolean };
export type Post = {
  id: string;
  communityId: string;
  kind: PostKind;
  body: string;
  /** "you", a person, or empty when the author isn’t shown */
  authorId: string;
  author: string;
  anonymous: boolean;
  mine: boolean;
  at: When;
  replies: Reply[];
};
export type Proposal = { id: string; name: string; status: ReviewStatus };
export type ReviewStatus = "pending" | "approved" | "declined";

export type Circle = {
  id: string;
  name: string;
  planId: string | null;
  status: "invited" | "joined";
  members: Array<Named & { status: "invited" | "joined" }>;
  /** The day a shared challenge began */
  challengeOn: string | null;
};
export type Message = { id: string; authorId: string; author: string; body: string; at: When };

export type BuddyProfile = {
  status: ReviewStatus;
  paused: boolean;
  topics: BuddyTopic[];
  localities: Locality[];
  slots: Slot[];
  about: string;
};
export type BuddyRequest = {
  id: string;
  topic: BuddyTopic;
  locality: Locality;
  slot: Slot;
  details: string;
  at: When;
  status: "open" | "offered" | "matched" | "resolved" | "ended" | "expired" | "withdrawn";
  /** "asker" when it is yours, "buddy" when you offered or are helping */
  role: "asker" | "buddy";
  /** The other person, once there is one */
  person: (Named & { about: string }) | null;
};
/** What an approved buddy sees before offering. There is no name. */
export type OpenRequest = Pick<BuddyRequest, "id" | "topic" | "locality" | "slot" | "details" | "at">;

export type AwardKind = "took-part" | "solo" | "milestone" | "hosted" | "helped" | "buddied" | "sponsored";
export type Award = {
  id: string;
  kind: AwardKind;
  xp: number;
  credits: number;
  /** Credits not spent yet */
  left: number;
  on: string;
  expiresOn: string | null;
};
export type Benefit = { id: string; partner: string; title: string; detail: string; credits: number; left: number };
export type Redemption = { id: string; title: string; partner: string; code: string; on: string };

export type Note = { id: string; kind: "appreciation" | "feedback"; from: string; body: string; planTitle: string; at: When };
export type Standing = {
  id: string;
  level: "warning" | "pause";
  reason: string;
  until: string | null;
  at: When;
  appeal: "none" | "open" | "upheld" | "lifted";
};
export type DeskItem = {
  item: "report" | "appeal" | "buddy" | "creator" | "community";
  id: string;
  title: string;
  /** What was written, or what the person applied with */
  text: string;
  about: string;
  details: string;
  /** Earlier decisions about the same person */
  history: number;
  at: When;
};

export type Settings = { about: string; suggestions: boolean; motivation: Motivation; challenge: ChallengeId | null; challengeOn: string | null };

/** Everything beyond plans and places: communities, conversations, buddies, rewards and safety. */
export type Social = {
  communities: Community[];
  posts: Post[];
  proposals: Proposal[];
  circles: Circle[];
  /** Plans whose circle the member said no to */
  circlesDeclined: string[];
  /** By conversation: plan-7, circle-3, direct-<person>, buddy-4 */
  messages: Record<string, Message[]>;
  unread: Record<string, number>;
  blocked: Named[];
  buddy: BuddyProfile | null;
  requests: BuddyRequest[];
  openRequests: OpenRequest[];
  awards: Award[];
  benefits: Benefit[];
  redemptions: Redemption[];
  /** Credits other members have paid forward */
  pool: number;
  /** Can use the pool: new members, once a month */
  poolOpen: boolean;
  /** Outings the member means to do */
  intentions: Array<{ outingId: string; date: string }>;
  settings: Settings;
  creator: { status: ReviewStatus; skill: string; about: string } | null;
  /** Whether approved creators can publish paid experiences */
  paidOpen: boolean;
  notes: Note[];
  /** Plans and people already thanked, as plan/person */
  thanked: string[];
  feedbackGiven: string[];
  /** Plans where the host said the member didn’t come */
  absences: string[];
  /** People the member marked absent, as plan/person */
  markedAbsent: string[];
  /** Parts of paid experiences taken as a free place */
  freeStages: string[];
  standings: Standing[];
  /** Belongs to the safety team */
  staff: boolean;
  desk: DeskItem[];
};

export type SocialCommand =
  | { type: "join-community" | "leave-community"; id: string }
  | { type: "post"; communityId: string; kind: PostKind; body: string; anonymous: boolean }
  | { type: "reply"; postId: string; body: string }
  | { type: "remove"; kind: "post" | "reply"; id: string }
  | { type: "mark-helpful"; replyId: string }
  | { type: "propose-community"; name: string; about: string; interest: Interest; locality: Locality | null; agree: boolean }
  | { type: "say"; key: string; body: string }
  | { type: "read"; key: string }
  | { type: "answer-circle"; planId: string; join: boolean }
  | { type: "start-circle"; name: string; personIds: string[] }
  | { type: "answer-invite"; circleId: string; join: boolean }
  | { type: "circle-challenge"; circleId: string }
  | { type: "block" | "unblock"; personId: string }
  | { type: "report"; kind: ReportKind; id: string; reason: ReportReason; details: string }
  | { type: "appeal"; id: string; text: string }
  | { type: "buddy-apply"; topics: BuddyTopic[]; localities: Locality[]; slots: Slot[]; about: string; agree: boolean }
  | { type: "buddy-pause"; paused: boolean }
  | { type: "buddy-ask"; topic: BuddyTopic; locality: Locality; slot: Slot; details: string }
  | { type: "buddy-offer"; id: string }
  | { type: "buddy-answer"; id: string; accept: boolean }
  | { type: "buddy-close"; id: string; outcome: "resolved" | "rematch" | "withdrawn" | "ended" }
  | { type: "thank"; planId: string; personId: string; body: string }
  | { type: "feedback"; planId: string; body: string }
  | { type: "mark-absent"; planId: string; personId: string }
  | { type: "dispute-absence"; planId: string }
  | { type: "plan-outing" | "unplan-outing"; outingId: string; date: string }
  | { type: "save-settings"; about: string; suggestions: boolean; motivation: Motivation }
  | { type: "take-challenge"; challenge: ChallengeId | null }
  | { type: "redeem"; benefitId: string; fromPool: boolean }
  | { type: "donate"; credits: number }
  | { type: "creator-apply"; skill: string; about: string; agree: boolean }
  | { type: "desk-decide"; item: DeskItem["item"]; id: string; decision: DeskDecision };

export type DeskDecision = "dismiss" | "remove" | "warn" | "pause" | "approve" | "decline" | "uphold" | "lift";

/** Assumptions until Vinayak confirms them. The live app’s copy is in the database migration. */
export const RULES = {
  xp: { "took-part": 10, solo: 5, milestone: 0, hosted: 20, helped: 20, buddied: 20, sponsored: 20 } satisfies Record<AwardKind, number>,
  /** Every kind of contribution earns the same */
  contributionCredits: 10,
  /** Contributions that earn credits each week. Later ones still earn XP. */
  creditedPerWeek: 3,
  milestones: [1, 5, 10, 25, 50],
  milestoneCredits: 10,
  creditDays: 180,
  newMemberDays: 90,
  contributionsToPropose: 3,
  activeBuddyRequests: 2,
  talkDaysAfterPlan: 7,
} as const;
