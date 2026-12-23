import type { Command } from "@/lib/domain/types";

/** What someone was doing when we asked them to sign in, kept for the tab their email link opens. */
export type Intent = { id: string; command: Command; success?: string; from: string; until: number };

const KEY = "familr:intent";
const HOUR = 3_600_000;
/** Things that are safe to finish later. Nothing with someone’s own words in it is kept. */
const KEPT: ReadonlySet<Command["type"]> = new Set(["confirm", "join-waitlist", "register-demand", "toggle-saved", "plan-outing", "log-visit", "keep-place"] as const);

const PAGES = /^\/(home|explore|nearby|places|create|circles|community|buddy|journey|rewards|ask|creator|plans\/[a-z0-9-]{1,60}|community\/[a-z0-9-]{1,60})$/;
const FILTERS = new Set(["interest", "area", "with", "budget", "when", "for", "wider", "repeat"]);
/** Only pages of ours, with only the filters we know. Anything else goes Home. */
export function safePath(path: unknown): string {
  if (typeof path !== "string" || !path.startsWith("/") || path.startsWith("//") || path.includes("\\")) return "/home";
  const [page = "", query = ""] = path.split("#")[0]!.split("?");
  if (!PAGES.test(page)) return "/home";
  const params = [...new URLSearchParams(query)].filter(([name, value]) => FILTERS.has(name) && /^[a-z0-9,-]{1,80}$/.test(value));
  return params.length ? `${page}?${params.map(([name, value]) => `${name}=${value}`).join("&")}` : page;
}

type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;
const quietly = <T,>(action: () => T): T | null => { try { return action(); } catch { return null; } };

export function keepIntent(storage: () => Store, intent: Omit<Intent, "until">, now: number): boolean {
  if (!KEPT.has(intent.command.type)) return false;
  return quietly(() => { storage().setItem(KEY, JSON.stringify({ ...intent, from: safePath(intent.from), until: now + HOUR })); return true; }) ?? false;
}
export const dropIntent = (storage: () => Store) => void quietly(() => storage().removeItem(KEY));

export function readIntent(storage: () => Store, now: number): Intent | null {
  return quietly(() => {
    const value = JSON.parse(storage().getItem(KEY) ?? "null") as Partial<Intent> | null;
    if (!value || typeof value.id !== "string" || typeof value.until !== "number" || value.until < now || value.until > now + HOUR || !value.command || !KEPT.has(value.command.type)) return null;
    return { id: value.id, command: value.command, from: safePath(value.from), until: value.until, ...(typeof value.success === "string" ? { success: value.success } : {}) };
  });
}

/** Whoever takes it first finishes it. Every other tab gets null. */
export async function takeIntent(storage: () => Store, now: number, id?: string): Promise<Intent | null> {
  const take = () => {
    const intent = readIntent(storage, now);
    if (!intent || (id && intent.id !== id)) return null;
    dropIntent(storage);
    return intent;
  };
  return typeof navigator !== "undefined" && navigator.locks ? navigator.locks.request("familr:intent", take) : take();
}
