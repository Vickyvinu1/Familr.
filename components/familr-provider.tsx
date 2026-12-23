"use client";

import { useRouter } from "next/navigation";
import { createContext, use, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { initialState } from "@/lib/demo/catalogue";
import type { Command, State } from "@/lib/domain/types";
import { GUEST_COMMANDS, LOCAL_COMMANDS, transition } from "@/lib/domain/transition";
import { findStage } from "@/lib/domain/selectors";
import { createTracker, INTERACTIONS, outcomesOf, type Event, type Track } from "@/lib/analytics/events";
import { dropIntent, keepIntent, readIntent, takeIntent } from "@/lib/intent";
import { LIVE } from "@/lib/live/client";
import { createLiveStore, emptyState } from "@/lib/live/store";
import type { PersonaId } from "@/lib/domain/practice-types";
import { isPractising, PRACTICE_KEY, setPractising } from "@/lib/practice";
import { createStore } from "@/lib/store/store";
import { RegisterDialog } from "./register-dialog";

type RunOptions = {
  /** Announced when the command works */
  success?: string;
  /** Called with the new state, also after a guest has registered */
  onDone?: (state: State) => void;
};
type Notice = { id: number; tone: "success" | "error"; message: string };
/** Without a command, someone chose to sign in and nothing follows */
type Pending = { id: string; command: Command | null; options: RunOptions; /** Where it began, when that was another tab */ from?: string };

type FamilrContext = {
  state: State;
  actions: {
    /** Runs a command. Guests are asked to register first, then the command continues. */
    run: (command: Command, options?: RunOptions) => void;
    reset: () => void;
    /** Looks for what other people did. The demo has nobody else. */
    refresh: () => void;
    notify: (message: string, tone?: Notice["tone"]) => void;
    signIn: () => void;
    signOut: () => void;
    deleteAccount: () => void;
    /** Starts again as a made-up newcomer among AI members. Live, it keeps apart from real plans. */
    practise: (persona: PersonaId) => void;
    leavePractice: () => void;
    /** Notes a step for familr’s own totals. Live, only with someone’s agreement. */
    track: Track;
  };
  meta: {
    /** False until the saved state or the database has loaded */
    ready: boolean;
    /** Real accounts and plans, not the demo */
    live: boolean;
  };
};

const Context = createContext<FamilrContext | null>(null);

export function useFamilr(): FamilrContext {
  const value = use(Context);
  if (!value) throw new Error("useFamilr needs FamilrProvider");
  return value;
}

/** Practice in the live version runs on the demo’s store, so nothing in it can reach the database. */
const practising = isPractising();
const live = LIVE && !practising ? createLiveStore() : null;
const demo = live ? null : createStore(() => window.localStorage, practising ? PRACTICE_KEY : undefined);
const store = (live ?? demo)!;
const serverState = LIVE ? emptyState() : initialState();
const NOTICE_MS = 6000;
const STALE_MS = 30_000;
const storage = () => window.localStorage;
/** The tab the person is looking at gets to finish first */
const HIDDEN_WAIT_MS = 4000;
/** Read before the sign-in code tidies the address */
const arrivedByLink = typeof window !== "undefined" && live !== null && /[#?&](access_token|code|token_hash)=/.test(window.location.href);

/** The demo keeps its events on the page, where tests can read them. Live, what came of a step is counted from the records instead. */
function send(event: Event) {
  if (live) {
    if (INTERACTIONS.has(event.name)) void live.measure(event);
    return;
  }
  const page = window as unknown as { familrEvents?: Event[] };
  (page.familrEvents ??= []).push(event);
}
let tracker: Track | undefined;
const track: Track = (...event) => {
  tracker ??= createTracker({ mode: live ? "live" : "demo", visit: crypto.randomUUID(), now: Date.now, send });
  tracker(...event);
};
const started = (command: Command) => {
  if (command.type !== "confirm") return;
  const plan = findStage(store.getState(), command.stageIds[0] ?? "")?.plan;
  if (plan) track("join_started", { surface: "plan", category: plan.interest, plan: plan.id }, store.getState().member ? "member" : "guest");
};

export function FamilrProvider({ children }: { children: React.ReactNode }) {
  const state = useSyncExternalStore(store.subscribe, store.getState, () => serverState);
  const [ready, setReady] = useState(false);
  const [unreachable, setUnreachable] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [pending, setPending] = useState<Pending | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const sending = useRef(false);
  const sentEmail = useRef("");
  const arrived = useRef(false);
  const router = useRouter();

  const load = useCallback(async () => {
    try {
      await store.load();
      // Nothing left to practise with, such as after clearing the browser
      if (practising && !store.getState().practice) {
        setPractising(false);
        return window.location.reload();
      }
      setReady(true);
      setUnreachable(false);
    } catch {
      setUnreachable(true);
    }
  }, []);

  useEffect(() => {
    void load();
    if (!live) {
      const reload = () => void load();
      window.addEventListener("storage", reload);
      return () => window.removeEventListener("storage", reload);
    }
    // Other people change plans too, so look again when someone comes back to the page
    let last = Date.now();
    const refresh = () => {
      if (document.visibilityState !== "visible" || Date.now() - last < STALE_MS) return;
      last = Date.now();
      void load();
    };
    document.addEventListener("visibilitychange", refresh);
    const stop = live.watchSession();
    return () => {
      document.removeEventListener("visibilitychange", refresh);
      stop();
    };
  }, [load]);

  const notify = useCallback((message: string, tone: Notice["tone"] = "success") => {
    clearTimeout(timer.current);
    setNotice({ id: Date.now(), tone, message });
    timer.current = setTimeout(() => setNotice(null), NOTICE_MS);
  }, []);

  // An old or used email link comes back with a reason in the address, which nobody would notice
  useEffect(() => {
    if (!live || !/[#&]error(_code)?=/.test(window.location.hash)) return;
    window.history.replaceState(null, "", window.location.pathname);
    notify("That link has expired or was already used. Ask for a new one.", "error");
    const kept = readIntent(storage, Date.now());
    setPending(kept ? { id: kept.id, command: kept.command, options: { success: kept.success }, from: kept.from } : { id: "", command: null, options: {} });
  }, [notify]);

  const execute = useCallback(
    async (command: Command, { success, onDone }: RunOptions) => {
      const saves = live !== null && !LOCAL_COMMANDS.has(command.type) && command.type !== "read";
      // A second press while the first is on its way would only repeat it
      if (saves && sending.current) return;
      sending.current = saves;
      const before = store.getState();
      started(command);
      const result = await store.dispatch(command);
      if (saves) sending.current = false;
      if (result.ok) outcomesOf(command, before, result.state).forEach(({ name, details, key }) => track(name, details, key));
      if (!result.ok) notify(result.error.message, "error");
      else {
        if (success) notify(success);
        onDone?.(result.state);
      }
    },
    [notify],
  );

  const run = useCallback(
    (command: Command, options: RunOptions = {}) => {
      if (store.getState().member || GUEST_COMMANDS.has(command.type)) return void execute(command, options);
      started(command);
      setPending({ id: crypto.randomUUID(), command, options });
    },
    [execute],
  );

  // Signing in can also finish in another tab, through the link in the email
  const member = state.member;
  useEffect(() => {
    if (!pending || !member) return;
    const { id, command, options, from } = pending;
    track("auth_completed", { surface: "sign-in" });
    setPending(null);
    if (!command) return;
    void (async () => {
      // It was only kept if an email went out. Then the tab from that email may finish it instead.
      if (live && readIntent(storage, Date.now())?.id === id) {
        if (document.visibilityState === "hidden") await new Promise((resolve) => setTimeout(resolve, HIDDEN_WAIT_MS));
        if (!(await takeIntent(storage, Date.now(), id))) return void load();
      } else if (sentEmail.current === id) return void load();
      if (from) router.push(from);
      await execute(command, options);
    })();
  }, [execute, load, member, pending, router]);

  // A member who opened the link in their email comes back to what they were doing, even in a new tab
  useEffect(() => {
    if (!arrivedByLink || !member || !ready || arrived.current) return;
    arrived.current = true;
    void takeIntent(storage, Date.now()).then((intent) => {
      if (!intent) return;
      router.push(intent.from);
      void execute(intent.command, { success: intent.success });
    });
  }, [execute, member, ready, router]);

  // Someone who followed that link still has to give a name
  const needsName = Boolean(live && state.account && !member);
  useEffect(() => {
    if (!needsName) return;
    const kept = readIntent(storage, Date.now());
    setPending((current) => current ?? (kept && arrivedByLink ? { id: kept.id, command: kept.command, options: { success: kept.success }, from: kept.from } : { id: "", command: null, options: {} }));
  }, [needsName]);

  const actions = useMemo<FamilrContext["actions"]>(
    () => ({
      run,
      notify,
      reset() {
        demo?.reset();
        notify("Started over. Everything is back to day one.");
      },
      refresh() {
        if (live) void load();
      },
      signIn() {
        // Choosing to sign in starts afresh, so nothing older joins in
        dropIntent(storage);
        setPending({ id: "", command: null, options: {} });
      },
      track,
      async signOut() {
        await live?.account.signOut();
        notify("You’re signed out.");
      },
      async deleteAccount() {
        const problem = await live?.account.deleteAccount();
        if (problem) notify(problem, "error");
        else notify("Your account and everything in it is deleted.");
      },
      practise(persona) {
        const command: Command = { type: "practise", persona };
        if (demo) return run(command, { onDone: () => router.push("/home") });
        createStore(() => window.localStorage, PRACTICE_KEY).dispatch(command);
        if (setPractising(true)) window.location.assign("/home");
        else notify("Your browser is blocking storage, and practice needs it.", "error");
      },
      leavePractice() {
        demo?.reset();
        if (!practising) return router.push("/start");
        setPractising(false);
        window.location.assign("/start");
      },
    }),
    [run, notify, load, router],
  );
  const value = useMemo(() => ({ state, actions, meta: { ready, live: ready ? live !== null : LIVE } }), [state, actions, ready]);

  return (
    <Context value={value}>
      {unreachable ? (
        <div className="unreachable" role="alert">
          <p>{ready ? "We can’t reach familr, so this may be out of date." : "We can’t reach familr right now."}</p>
          <button type="button" className="button button-outline" onClick={() => void load()}>Try again</button>
        </div>
      ) : null}
      {children}
      {pending && !member ? (
        <RegisterDialog
          account={live?.account}
          signedIn={Boolean(state.account)}
          continues={pending.command !== null}
          onSent={() => {
            const { id, command, options, from } = pending;
            if (!command) return;
            if (keepIntent(storage, { id, command, from: from ?? `${window.location.pathname}${window.location.search}`, ...(options.success ? { success: options.success } : {}) }, Date.now())) sentEmail.current = id;
          }}
          onClose={() => {
            if (pending.command) dropIntent(storage);
            setPending(null);
          }}
          onRegister={async (name, adult) => {
            const command: Command = { type: "register", name, adult };
            // The same checks as the demo, so mistakes show beside their field
            const check = transition(initialState(), command);
            return check.ok ? store.dispatch(command) : check;
          }}
        />
      ) : null}
      <div className="notice-region" aria-live="polite" aria-atomic="true">
        {notice ? (
          <p key={notice.id} className="notice" data-tone={notice.tone}>
            {notice.message}
          </p>
        ) : null}
      </div>
    </Context>
  );
}
