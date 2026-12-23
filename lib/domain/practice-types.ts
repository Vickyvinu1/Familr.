export type PersonaId = "student" | "worker" | "parent";

/** Something an AI member sends in practice. Real members can’t send these. */
export type Invitation = {
  id: string;
  /** “hello” asks to talk. “plan” asks someone along. */
  kind: "hello" | "plan";
  personId: string;
  planId: string | null;
  note: string;
  at: string;
  status: "new" | "accepted" | "declined";
};

/** How far someone is with being shown around */
export type Guide = { on: boolean; skipped: string[] };

export type PracticeCommand =
  | { type: "practise"; persona: PersonaId }
  | { type: "answer-member"; id: string; accept: boolean }
  | { type: "member-says"; key: string; personId: string; body: string }
  | { type: "guide"; on: boolean }
  | { type: "guide-skip"; step: string };
