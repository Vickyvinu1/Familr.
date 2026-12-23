import type { Circle } from "./social-types";
import type { Result, State } from "./types";

/** A place someone recommends to a circle. Only people in that circle see it. */
export type Tip = {
  circleId: string;
  /** The place’s ID in our copy of OpenStreetMap */
  id: string;
  note: string;
  /** Null when it’s the member’s own */
  by: { id: string; name: string } | null;
};
export type TipCommand =
  | { type: "recommend-place"; id: string; circleId: string; note: string }
  | { type: "unrecommend-place"; id: string; circleId: string };

export const isTipCommand = (command: { type: string }): command is TipCommand => command.type === "recommend-place" || command.type === "unrecommend-place";
export const joinedCircles = (state: State): Circle[] => state.social.circles.filter(({ status }) => status === "joined");

/** What the member can see now: their circles’ tips, without anyone they’ve blocked */
export function seenTips(state: State): Tip[] {
  const circles = new Set(joinedCircles(state).map(({ id }) => id));
  const blocked = new Set(state.social.blocked.map(({ id }) => id));
  return state.tips.filter(({ circleId, by }) => circles.has(circleId) && !(by && blocked.has(by.id)));
}

const MOST = 200;
const PLACE_ID = /^osm-[nwr][0-9]{5,20}$/;

/** The live app’s copy of these rules is private.act_tip in the database. */
export function tipTransition(state: State, command: TipCommand): Result {
  const fail = (message: string): Result => ({ ok: false, error: { message } });
  const others = state.tips.filter(({ by, circleId, id }) => by || circleId !== command.circleId || id !== command.id);
  if (command.type === "unrecommend-place") return { ok: true, state: { ...state, tips: others } };
  const note = command.note.trim();
  if (!joinedCircles(state).some(({ id }) => id === command.circleId)) return fail("Choose a circle you’re in.");
  if (!PLACE_ID.test(command.id)) return fail("We couldn’t recommend that place.");
  if (note.length > 200) return fail("Keep it under 200 characters.");
  if (others.filter(({ by }) => !by).length >= MOST) return fail("You’ve recommended 200 places. Take one back to add another.");
  return { ok: true, state: { ...state, tips: [{ circleId: command.circleId, id: command.id, note, by: null }, ...others] } };
}
