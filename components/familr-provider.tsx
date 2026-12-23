"use client";

import { createContext, use, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { initialState } from "@/lib/demo/catalogue";
import type { Command, State } from "@/lib/domain/types";
import { transition } from "@/lib/domain/transition";
import { LIVE } from "@/lib/live/client";
import { createLiveStore, emptyState } from "@/lib/live/store";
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
type Pending = { command: Command | null; options: RunOptions };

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

const demo = LIVE ? null : createStore(() => window.localStorage);
const live = LIVE ? createLiveStore() : null;
const store = (live ?? demo)!;
const serverState = LIVE ? emptyState() : initialState();
const NOTICE_MS = 6000;
const STALE_MS = 30_000;
const GUEST_COMMANDS: Command["type"][] = ["register", "set-preferences", "demo-advance", "demo-release-place"];

export function FamilrProvider({ children }: { children: React.ReactNode }) {
  const state = useSyncExternalStore(store.subscribe, store.getState, () => serverState);
  const [ready, setReady] = useState(false);
  const [unreachable, setUnreachable] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [pending, setPending] = useState<Pending | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const sending = useRef(false);

  const load = useCallback(async () => {
    try {
      await store.load();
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
    setPending({ command: null, options: {} });
  }, [notify]);

  const execute = useCallback(
    async (command: Command, { success, onDone }: RunOptions) => {
      const saves = live !== null && command.type !== "set-preferences" && command.type !== "read";
      // A second press while the first is on its way would only repeat it
      if (saves && sending.current) return;
      sending.current = saves;
      const result = await store.dispatch(command);
      if (saves) sending.current = false;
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
      if (!store.getState().member && !GUEST_COMMANDS.includes(command.type)) setPending({ command, options });
      else void execute(command, options);
    },
    [execute],
  );

  // Signing in can also finish in another tab, through the link in the email
  const member = state.member;
  useEffect(() => {
    if (!pending || !member) return;
    setPending(null);
    if (pending.command) void execute(pending.command, pending.options);
  }, [execute, member, pending]);

  // Someone who followed that link still has to give a name
  const needsName = Boolean(live && state.account && !member);
  useEffect(() => {
    if (needsName) setPending((current) => current ?? { command: null, options: {} });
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
      signIn: () => setPending({ command: null, options: {} }),
      async signOut() {
        await live?.account.signOut();
        notify("You’re signed out.");
      },
      async deleteAccount() {
        const problem = await live?.account.deleteAccount();
        if (problem) notify(problem, "error");
        else notify("Your account and everything in it is deleted.");
      },
    }),
    [run, notify, load],
  );
  const value = useMemo(() => ({ state, actions, meta: { ready, live: LIVE } }), [state, actions, ready]);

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
          onClose={() => setPending(null)}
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
