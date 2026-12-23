import { describe, expect, it } from "vitest";
import { initialState } from "@/lib/demo/catalogue";
import { invitation, mention, peopleToAsk, question, readMessage } from "@/lib/domain/share";
import { transition } from "@/lib/domain/transition";
import type { Command, State } from "@/lib/domain/types";

const run = (state: State, ...commands: Command[]) => commands.reduce((current, command) => {
  const result = transition(current, command);
  if (!result.ok) throw new Error(result.error.message);
  return result.state;
}, state);
const id = "osm-n123456";

describe("asking and inviting", () => {
  it("offers only circles and connections", () => {
    const member = run(initialState(), { type: "register", name: "Asha", adult: true });
    expect(peopleToAsk(member)).toEqual({});
    const met = run(member, { type: "confirm", stageIds: ["saturday-badminton-breakfast-1"] }, { type: "demo-advance" }, { type: "reconnect", planId: "saturday-badminton-1", personIds: ["arjun", "nila"] });
    const people = Object.keys(peopleToAsk(met));
    expect(people.length).toBeGreaterThan(0);
    expect(people.every((key) => /^(direct|circle)-/.test(key))).toBe(true);
    const blocked = run(met, { type: "block", personId: people[0]!.replace("direct-", "") });
    expect(Object.keys(peopleToAsk(blocked))).not.toContain(people[0]);
  });

  it("sends a place with its day and words, and reads it back as a link", () => {
    const sent = readMessage(invitation("Demo Books", id, "2026-12-26", " Coffee after? "));
    expect(sent.text).toMatch(/^Would you like to go to Demo Books with me on .*26.*\?\nCoffee after\?$/);
    expect(sent.href).toBe(`/nearby?place=${id}`);
    expect(readMessage(mention("Demo Books", id, "")).text).toBe("I think you’d like Demo Books.");
  });

  it("asks about a kind or someone’s words, and leaves out where they are", () => {
    expect(readMessage(question({ kind: "eat" }, "hsr", "")).href).toBe("/nearby?area=hsr&kind=eat");
    const own = readMessage(question({ words: "books & tea" }, null, ""));
    expect(new URLSearchParams(own.href!.slice(8)).get("q")).toBe("books & tea");
    expect(own.text).toBe("What would you recommend for “books & tea”?");
  });

  it.each(["Hi\nhttps://example.com", "Hi\n//example.com", "Hi\n/nearby?place=osm-1", "Hi\n/nearby?next=https://example.com", "/nearby?kind=eat", "Hi\n/nearby?kind=food and more"])("leaves %j as plain text", (body) => {
    expect(readMessage(body)).toEqual({ text: body, href: null });
  });
});
