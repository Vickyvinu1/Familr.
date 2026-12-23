import { initialState } from "@/lib/demo/catalogue";
import { transition } from "@/lib/domain/transition";
import type { Command, Result, State } from "@/lib/domain/types";

const KEY = "familr:v1";

type Storage = Pick<globalThis.Storage, "getItem" | "setItem" | "removeItem">;

export type Store = {
  getState: () => State;
  subscribe: (listener: () => void) => () => void;
  dispatch: (command: Command) => Result;
  load: () => void;
  reset: () => void;
};

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** Returns null for anything that isn’t a complete saved state of this version. */
export function parseState(raw: string | null): State | null {
  if (!raw) return null;
  try {
    const value: unknown = JSON.parse(raw);
    if (!isObject(value)) return null;
    const template: Record<string, unknown> = initialState();
    const complete = Object.entries(template).every(([name, sample]) => {
      const saved = value[name];
      if (name === "member") return saved === null || (isObject(saved) && typeof saved.name === "string");
      if (Array.isArray(sample)) return Array.isArray(saved);
      if (isObject(sample)) return isObject(saved);
      return typeof saved === typeof sample;
    });
    return complete && value.version === template.version ? (value as State) : null;
  } catch {
    return null;
  }
}

/** Storage can be blocked or full. The demo then carries on in memory. */
export function createStore(getStorage: () => Storage): Store {
  let state = initialState();
  const listeners = new Set<() => void>();
  const attempt = <T,>(action: (storage: Storage) => T): T | null => {
    try {
      return action(getStorage());
    } catch {
      return null;
    }
  };
  const set = (next: State) => {
    if (next === state) return;
    state = next;
    listeners.forEach((listener) => listener());
  };
  return {
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    dispatch(command) {
      const result = transition(state, command);
      if (result.ok && result.state !== state) {
        set(result.state);
        attempt((storage) => storage.setItem(KEY, JSON.stringify(state)));
      }
      return result;
    },
    load: () => set(parseState(attempt((storage) => storage.getItem(KEY))) ?? initialState()),
    reset() {
      attempt((storage) => storage.removeItem(KEY));
      set(initialState());
    },
  };
}
