import { describe, expect, it } from "vitest";
import { initialState } from "@/lib/demo/catalogue";
import { createStore, parseState } from "@/lib/store/store";

const memory = (seed?: string) => {
  let value = seed ?? null;
  return { getItem: () => value, setItem: (_: string, next: string) => void (value = next), removeItem: () => void (value = null), read: () => value };
};

describe("saved state", () => {
  it.each(["", "not json", "null", "[]", '{"version":99}', '{"version":1}', '{"version":1,"today":5}'])(
    "starts fresh from %j",
    (raw) => expect(parseState(raw)).toBeNull(),
  );
  it("round-trips", () => {
    expect(parseState(JSON.stringify(initialState()))).toEqual(initialState());
  });
  it("saves, restores and resets", () => {
    const storage = memory();
    createStore(() => storage).dispatch({ type: "register", name: "Asha", adult: true });
    const again = createStore(() => storage);
    again.load();
    expect(again.getState().member?.name).toBe("Asha");
    again.reset();
    expect(again.getState()).toEqual(initialState());
    expect(storage.read()).toBeNull();
  });
  it("keeps working when storage is blocked", () => {
    const store = createStore(() => { throw new Error("blocked"); });
    store.load();
    expect(store.dispatch({ type: "register", name: "Asha", adult: true }).ok).toBe(true);
    expect(store.getState().member?.name).toBe("Asha");
  });
  it("tells listeners about changes but not about failures", () => {
    const store = createStore(() => memory());
    let calls = 0;
    store.subscribe(() => calls++);
    store.dispatch({ type: "register", name: "", adult: true });
    expect(calls).toBe(0);
    store.dispatch({ type: "register", name: "Asha", adult: true });
    expect(calls).toBe(1);
  });
});
