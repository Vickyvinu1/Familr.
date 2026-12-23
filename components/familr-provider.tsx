"use client";

import { createContext, use, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { initialState } from "@/lib/demo/catalogue";
import type { Command, Result, State } from "@/lib/domain/types";
import { createStore } from "@/lib/store/store";
import { RegisterDialog } from "./register-dialog";

type RunOptions = {
  /** Announced when the command works */
  success?: string;
  /** Called with the new state, also after a guest has registered */
  onDone?: (state: State) => void;
};
type Notice = { id: number; tone: "success" | "error"; message: string };

type FamilrContext = {
  state: State;
  actions: {
    /** Runs a command. Guests are asked to register first, then the command continues. */
    run: (command: Command, options?: RunOptions) => Result | null;
    reset: () => void;
    notify: (message: string, tone?: Notice["tone"]) => void;
  };
  /** False until the browser’s saved state has loaded */
  meta: { ready: boolean };
};

const Context = createContext<FamilrContext | null>(null);

export function useFamilr(): FamilrContext {
  const value = use(Context);
  if (!value) throw new Error("useFamilr needs FamilrProvider");
  return value;
}

const store = createStore(() => window.localStorage);
const serverState = initialState();
const NOTICE_MS = 6000;

export function FamilrProvider({ children }: { children: React.ReactNode }) {
  const state = useSyncExternalStore(store.subscribe, store.getState, () => serverState);
  const [ready, setReady] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [pending, setPending] = useState<{ command: Command; options: RunOptions } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => {
    store.load();
    setReady(true);
    const reload = () => store.load();
    window.addEventListener("storage", reload);
    return () => window.removeEventListener("storage", reload);
  }, []);

  const notify = useCallback((message: string, tone: Notice["tone"] = "success") => {
    clearTimeout(timer.current);
    setNotice({ id: Date.now(), tone, message });
    timer.current = setTimeout(() => setNotice(null), NOTICE_MS);
  }, []);

  const execute = useCallback(
    (command: Command, { success, onDone }: RunOptions) => {
      const result = store.dispatch(command);
      if (!result.ok) notify(result.error.message, "error");
      else {
        if (success) notify(success);
        onDone?.(result.state);
      }
      return result;
    },
    [notify],
  );

  const run = useCallback(
    (command: Command, options: RunOptions = {}) => {
      const open: Command["type"][] = ["register", "set-preferences", "demo-advance", "demo-release-place"];
      if (!store.getState().member && !open.includes(command.type)) {
        setPending({ command, options });
        return null;
      }
      return execute(command, options);
    },
    [execute],
  );

  const reset = useCallback(() => {
    store.reset();
    notify("Started over. Everything is back to day one.");
  }, [notify]);

  const actions = useMemo(() => ({ run, reset, notify }), [run, reset, notify]);
  const value = useMemo(() => ({ state, actions, meta: { ready } }), [state, actions, ready]);

  return (
    <Context value={value}>
      {children}
      {pending ? (
        <RegisterDialog
          onClose={() => setPending(null)}
          onRegister={(name, adult) => {
            const result = store.dispatch({ type: "register", name, adult });
            if (result.ok) {
              setPending(null);
              execute(pending.command, pending.options);
            }
            return result;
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
