import { LIVE } from "@/lib/live/client";

/** Practice in the live version keeps its own state, apart from the member’s real plans. It lasts for one tab. */
export const PRACTICE_KEY = "familr:practice";
const FLAG = "familr:practising";

export function isPractising(): boolean {
  try {
    return LIVE && typeof window !== "undefined" && window.sessionStorage.getItem(FLAG) === "1";
  } catch {
    return false;
  }
}

/** False when the browser won’t keep it, so practice can’t begin beside real data. */
export function setPractising(on: boolean): boolean {
  try {
    if (on) window.sessionStorage.setItem(FLAG, "1");
    else window.sessionStorage.removeItem(FLAG);
    return true;
  } catch {
    return false;
  }
}
