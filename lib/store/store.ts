import { DEMO_CONTENT, initialState } from "@/lib/demo/catalogue";
import { PERSONAS } from "@/lib/demo/personas";
import { initialSocial } from "@/lib/demo/social";
import { transition } from "@/lib/domain/transition";
import { repairPreferences } from "@/lib/preferences";
import type { Command, Content, Result, State } from "@/lib/domain/types";

const KEY = "familr:v1";

type Storage = Pick<globalThis.Storage, "getItem" | "setItem" | "removeItem">;

export type Store = {
  getState: () => State;
  subscribe: (listener: () => void) => () => void;
  dispatch: (command: Command) => Result | Promise<Result>;
  load: () => void | Promise<void>;
};
export type DemoStore = Omit<Store, "dispatch" | "load"> & { dispatch: (command: Command) => Result; load: () => void; reset: () => void };

/** The demo’s own content ships with the app, so only what the visitor did is saved. */
function toSave(state: State): Omit<State, keyof Content> {
  const { plans: _plans, outings: _outings, people: _people, requests: _requests, daysAhead: _daysAhead, ...rest } = state;
  return rest;
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** Returns null for anything that isn’t a complete saved state of this version. */
export function parseState(raw: string | null): State | null {
  if (!raw) return null;
  try {
    const value: unknown = JSON.parse(raw);
    if (!isObject(value)) return null;
    const template: Record<string, unknown> = toSave(initialState());
    const complete = Object.entries(template).every(([name, sample]) => {
      const saved = value[name];
      // Added after the first release, so older saved states don’t have it
      if (saved === undefined && ["time", "offerEnds", "social", "dismissed", "guide", "practice", "invitations", "myPlaces", "tips", "tastes"].includes(name)) return true;
      if (name === "search") return true;
      if (name === "practice") return saved === null || (typeof saved === "string" && Object.hasOwn(PERSONAS, saved));
      if (name === "member") return saved === null || (isObject(saved) && typeof saved.name === "string");
      if (Array.isArray(sample)) return Array.isArray(saved);
      if (isObject(sample)) return isObject(saved);
      return typeof saved === typeof sample;
    });
    if (!complete || value.version !== template.version) return null;
    const social = { ...initialSocial(), ...(value.social as object) };
    return {
      ...initialState(), ...value, social, ...DEMO_CONTENT,
      preferences: repairPreferences(value.preferences),
      search: isObject(value.search) ? repairPreferences(value.search) : null,
    };
  } catch {
    return null;
  }
}

/** Storage can be blocked or full. The demo then carries on in memory. */
export function createStore(getStorage: () => Storage, key = KEY): DemoStore {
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
        attempt((storage) => storage.setItem(key, JSON.stringify(toSave(state))));
      }
      return result;
    },
    load: () => set(parseState(attempt((storage) => storage.getItem(key))) ?? initialState()),
    reset() {
      attempt((storage) => storage.removeItem(key));
      set(initialState());
    },
  };
}
