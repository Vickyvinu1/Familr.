import type { Event } from "@/lib/analytics/events";
import { getClient } from "./client";

/** Built in only when someone running familr turns it on. The database has its own switch, which starts off. */
export const CAN_MEASURE = process.env.NEXT_PUBLIC_MEASURE === "on";
const KEY = "familr:measure";

export const hasAgreed = () => {
  try {
    return CAN_MEASURE && localStorage.getItem(KEY) === "yes";
  } catch {
    return false;
  }
};
export function agree(yes: boolean) {
  try {
    if (yes) localStorage.setItem(KEY, "yes");
    else localStorage.removeItem(KEY);
  } catch {
    // Without storage nobody has agreed
  }
}

/** Goes to familr’s own database and nowhere else, and only from someone who said yes. Losing one never gets in the way. */
export async function sendEvent({ id, name, surface, category, results, plan }: Event): Promise<void> {
  if (!hasAgreed()) return;
  try {
    await (await getClient()).rpc("note_event", { event: { id, name, surface, category, results, plan_id: plan ? Number(plan) || null : null } });
  } catch {
    // Not worth telling anyone
  }
}
