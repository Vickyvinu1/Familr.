import type { Result, State } from "./types";

export type TasteCommand = { type: "keep-taste"; note: string } | { type: "drop-taste"; note: string };
export const isTasteCommand = (command: { type: string }): command is TasteCommand => command.type === "keep-taste" || command.type === "drop-taste";

export const MOST_TASTES = 12;
const LONGEST = 120;

/** The live app’s copy of these rules is private.act_taste in the database. */
export function tasteTransition(state: State, command: TasteCommand): Result {
  const note = command.note.trim();
  if (command.type === "drop-taste") return { ok: true, state: { ...state, tastes: state.tastes.filter((each) => each !== note) } };
  const fail = (message: string): Result => ({ ok: false, error: { message } });
  if (!note || note.length > LONGEST) return fail("We couldn’t keep that note.");
  if (state.tastes.includes(note)) return { ok: true, state };
  if (state.tastes.length >= MOST_TASTES) return fail("That’s 12 notes. Remove one to add another.");
  return { ok: true, state: { ...state, tastes: [...state.tastes, note] } };
}

/** Never worth remembering, even if someone would agree: mood, health, beliefs, diet, money, love and politics. */
const PRIVATE = /\b(sad|lonel|depress|anxi|stress|grie|mood|tired|health|ill\b|illness|sick|pain|disab|diabet|therap|medic|pregnan|allerg|religio|hindu|muslim|islam|christian|sikh|jain|buddhis|jewish|temple|church|mosque|pray|caste|vegan|vegetarian|non-?veg|halal|kosher|diet|gluten|lactose|weight|salary|debt|divorc|single\b|dating|gay|lesbian|bisexual|transgender|queer|politic|alcohol|sober)/i;
export const canRemember = (note: string) => note.trim().length > 0 && note.length <= LONGEST && !/[\d@]/.test(note) && !PRIVATE.test(note);
