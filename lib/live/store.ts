import type { SupabaseClient } from "@supabase/supabase-js";
import { NO_PREFERENCES, type Command, type PlanDraft, type Result, type State } from "@/lib/domain/types";
import type { Store } from "@/lib/store/store";
import { LOCAL_COMMANDS, transition } from "@/lib/domain/transition";
import { dropIntent } from "@/lib/intent";
import { readPreferences, repairPreferences } from "@/lib/preferences";
import { getClient } from "./client";
import { emptySocial, readRows, toInstant, toState } from "./read";
import { sendEvent } from "./measure";

const KEY = "familr:preferences";
const TRY_AGAIN = "That didn’t work. Check your connection and try again.";

/** Before the database has answered. Pages show that they are loading. */
export const emptyState = (): State => ({
  version: 1, today: "2000-01-01", time: "00:00", account: null, member: null, preferences: NO_PREFERENCES, search: null, dismissed: [],
  plans: [], published: [], outings: [], people: {}, requests: [], daysAhead: 28,
  saved: [], stages: {}, offerEnds: {}, released: {}, demand: [], reconnections: {}, social: emptySocial(), visits: {}, myPlaces: [], tips: [], tastes: [],
});

type Outcome = { data?: unknown; error: { code?: string; message: string } | null };
type Account = {
  sendCode: (email: string) => Promise<string | null>;
  verifyCode: (email: string, code: string) => Promise<string | null>;
  signOut: () => Promise<void>;
  deleteAccount: () => Promise<string | null>;
};
export type LiveStore = Store & { account: Account; watchSession: () => () => void; measure: typeof sendEvent };

const failed = (message: string): Result => ({ ok: false, error: { message } });

/** Why a sign-in email didn’t go, blaming the address only when the address is the problem. */
export function unsent({ status, code, message }: { status?: number; code?: string; message: string }): string {
  if (code === "email_address_not_authorized") {
    return "This preview can only email the familr team so far. Use the address of your Supabase account.";
  }
  if (status === 429) return tooMany(message);
  if (!status) return TRY_AGAIN;
  return status >= 500
    ? "We can’t send emails right now. Your address isn’t the problem. Try again in a few minutes."
    : "We couldn’t send an email there. Check the address and try again.";
}

/** One person has to wait seconds between emails. The whole project has an hourly limit, and then waiting a minute doesn’t help. */
export function tooMany(message: string): string {
  const seconds = /after (\d+) seconds?/.exec(message)?.[1];
  if (seconds) return `We’ve just sent you an email. You can ask for another in ${seconds} seconds.`;
  return "familr has reached its limit of sign-in emails for this hour. Try again in an hour. If you already have an email from us, its link still works for an hour after it was sent.";
}

/** The database words its own refusals for people. Anything else is a fault, and stays out of sight. */
export function readable(error: { code?: string; message: string }): string {
  if (["P0001", "P0002", "22023"].includes(error.code ?? "")) return error.message;
  if (error.code === "42501" || error.code === "PGRST301" || error.code === "PGRST303") return "Sign in again to continue.";
  console.error("Request failed:", error.code ?? "network");
  return TRY_AGAIN;
}

const planRow = (draft: PlanDraft) => ({
  title: draft.title, interest: draft.interest, locality: draft.locality, format: draft.format,
  details: draft.details ?? {}, repeats: draft.repeats ? Number(draft.repeats) : null,
  circle_id: draft.circleId ? Number(draft.circleId) : null, free_places: draft.freePlaces ?? 0, weeks: draft.weeks ?? 1,
  stages: draft.stages.map(({ date, start, end, cost, ...stage }) => ({
    title: stage.title, venue: stage.venue, capacity: stage.capacity,
    starts_at: toInstant(date, start), ends_at: toInstant(date, end),
    cost_kind: cost.kind, amount_rupees: cost.kind === "free" ? 0 : cost.amount, venue_status: stage.venueStatus ?? null,
  })),
});

type Own = Pick<State, "preferences" | "search" | "dismissed" | "guide">;
const NOTHING: Own = { preferences: NO_PREFERENCES, search: null, dismissed: [], guide: null };
const readGuide = (value: unknown): Own["guide"] => {
  if (typeof value !== "object" || value === null) return null;
  const { on, skipped } = value as Record<string, unknown>;
  return { on: on === true, skipped: Array.isArray(skipped) ? skipped.filter((step) => typeof step === "string") : [] };
};
/** What this browser remembers for its visitor. The first version kept only the filters, written like a link. */
export function parseOwn(saved: string | null): Own {
  if (!saved) return NOTHING;
  if (!saved.startsWith("{")) return { ...NOTHING, preferences: readPreferences(new URLSearchParams(saved)) ?? NO_PREFERENCES };
  const { preferences, search, dismissed, guide } = JSON.parse(saved) as Record<string, unknown>;
  return {
    preferences: repairPreferences(preferences),
    search: search ? repairPreferences(search) : null,
    dismissed: Array.isArray(dismissed) ? dismissed.filter((key) => typeof key === "string") : [],
    guide: readGuide(guide),
  };
}

/** What anyone may see, straight away, while the database answers for the person who is left. */
export const asGuest = (state: State): State => ({
  ...emptyState(), today: state.today, time: state.time, outings: state.outings,
  plans: state.plans.filter((plan) => !plan.circleId && !plan.cancelled && plan.stages.every((stage) => !state.stages[stage.id])).map((plan) => ({ ...plan, attendeeIds: [] })),
  social: { ...emptySocial(), communities: state.social.communities.map((community) => ({ ...community, joined: false })) },
});

/** Sends one command. The database decides whether it is allowed. */
export async function send(client: SupabaseClient, state: State, command: Command): Promise<Outcome> {
  const refuse = (message: string): Outcome => ({ error: { code: "P0001", message } });
  const ignoreRepeats = { ignoreDuplicates: true };
  const own = async () => (await client.auth.getSession()).data.session?.user.id;
  switch (command.type) {
    case "register":
      return client.rpc("register", { first_name: command.name, adult: command.adult });
    case "confirm":
      return client.rpc("confirm_places", {
        stage_ids: command.stageIds.map(Number), free: command.free ?? false,
        seen: command.seen?.map(({ stageId, date, start, cost }) => ({ stage_id: Number(stageId), starts_at: toInstant(date, start), cost_kind: cost.kind, amount_rupees: cost.kind === "free" ? 0 : cost.amount })) ?? null,
      });
    case "join-waitlist":
      return client.rpc("join_waitlist", { stage_id: Number(command.stageId) });
    case "leave-waitlist":
    case "cancel-place":
      return client.rpc("leave_stage", { stage_id: Number(command.stageId) });
    case "publish":
      return client.rpc("publish_plan", { plan: planRow(command.draft) });
    case "cancel-plan":
      return client.rpc("cancel_plan", { plan_id: Number(command.planId) });
    case "reconnect":
      if (command.personIds.length === 0) return refuse("Choose someone, or skip.");
      return client.rpc("answer_reconnection", { plan_id: Number(command.planId), chosen_ids: command.personIds });
    case "skip-reconnect":
      return client.rpc("answer_reconnection", { plan_id: Number(command.planId), chosen_ids: [] });
    case "toggle-saved":
      return state.saved.includes(command.id)
        ? client.from("saved_items").delete().eq("item_id", command.id)
        : client.from("saved_items").upsert({ member_id: await own(), item_id: command.id }, ignoreRepeats);
    case "register-demand":
      return client.from("demand").upsert({ ...command.entry, member_id: await own() }, ignoreRepeats);
    case "log-visit":
      return client.from("visits").upsert({ member_id: await own(), outing_id: command.outingId }, ignoreRepeats);
    case "keep-place":
    case "drop-place":
    case "note-place":
    case "went-place":
      return client.rpc("act_place", { command });
    case "recommend-place":
    case "unrecommend-place":
      return client.rpc("act_tip", { command });
    case "keep-taste":
    case "drop-taste":
      return client.rpc("act_taste", { command });
    case "set-preferences":
    case "set-search":
    case "dismiss":
    case "guide":
    case "guide-skip":
    case "practise":
    case "answer-member":
    case "member-says":
    case "demo-advance":
    case "demo-release-place":
      return refuse("That only works in the demo.");
    default:
      // Communities, conversations, buddies, rewards and safety all go through one function
      return client.rpc("act", { command });
  }
}

export function createLiveStore(): LiveStore {
  let state = emptyState();
  let loading: Promise<void> = Promise.resolve();
  const listeners = new Set<() => void>();
  const set = (next: State) => {
    state = next;
    listeners.forEach((listener) => listener());
  };

  function readSaved(): Own {
    try {
      return parseOwn(localStorage.getItem(KEY));
    } catch {
      return { preferences: state.preferences, search: state.search ?? null, dismissed: state.dismissed ?? [], guide: state.guide ?? null };
    }
  }
  /** Nothing of the last person stays on the screen or in the browser */
  function forget() {
    try {
      localStorage.removeItem(KEY);
    } catch {
      // Nothing was kept
    }
    dropIntent(() => localStorage);
    set(asGuest(state));
  }
  /** One at a time, so an older answer can’t replace a newer one. */
  function load(): Promise<void> {
    const next = loading.catch(() => {}).then(async () => {
      const rows = await readRows(await getClient());
      set({ ...toState(rows, NO_PREFERENCES, Date.now()), ...readSaved() });
    });
    loading = next;
    return next;
  }

  async function dispatchLive(command: Command): Promise<Result> {
    try {
      const { error } = await send(await getClient(), state, command);
      if (error) {
        // A refusal usually means this page is out of date
        await load().catch(() => {});
        return failed(readable(error));
      }
      await load();
      return { ok: true, state };
    } catch {
      return failed(TRY_AGAIN);
    }
  }

  return {
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    load,
    measure: sendEvent,
    dispatch(command) {
      if (!LOCAL_COMMANDS.has(command.type)) return dispatchLive(command);
      const result = transition(state, command);
      if (!result.ok) return result;
      const { preferences, search, dismissed, guide } = result.state;
      try {
        localStorage.setItem(KEY, JSON.stringify({ preferences, search, dismissed, guide }));
      } catch {
        // Kept in memory for this visit instead
      }
      set(result.state);
      return result;
    },
    watchSession() {
      let stopped = false;
      let stop = () => {};
      void getClient().then((client) => {
        if (stopped) return;
        const { data } = client.auth.onAuthStateChange((event) => {
          // Supabase holds a lock while it calls this, so the work has to wait
          if (event === "SIGNED_OUT" && state.account) setTimeout(forget, 0);
          if (event === "SIGNED_IN" || event === "SIGNED_OUT") setTimeout(() => void load().catch(() => {}), 0);
        });
        stop = () => data.subscription.unsubscribe();
      });
      return () => {
        stopped = true;
        stop();
      };
    },
    account: {
      async sendCode(email) {
        try {
          const client = await getClient();
          const { error } = await client.auth.signInWithOtp({ email, options: { emailRedirectTo: `${window.location.origin}/home` } });
          return error ? unsent(error) : null;
        } catch {
          return TRY_AGAIN;
        }
      },
      async verifyCode(email, code) {
        try {
          const client = await getClient();
          const { error } = await client.auth.verifyOtp({ email, token: code, type: "email" });
          if (error) return "That code didn’t work. Check it, or ask for a new one.";
          await load();
          return null;
        } catch {
          return TRY_AGAIN;
        }
      },
      async signOut() {
        forget();
        await (await getClient()).auth.signOut({ scope: "local" });
        await load();
      },
      async deleteAccount() {
        try {
          const client = await getClient();
          const { error } = await client.rpc("delete_account");
          if (error) return readable(error);
          forget();
          await client.auth.signOut({ scope: "local" });
          await load();
          return null;
        } catch {
          return TRY_AGAIN;
        }
      },
    },
  };
}
