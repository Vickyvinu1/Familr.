import { describe, expect, it, vi } from "vitest";
import { createCompanion, hideContacts, parseCompanionRequest, type CompanionRequest } from "@/lib/ai/companion";
import { createAsk, geminiMode, type Ask } from "@/lib/ai/gemini";
import { initialState } from "@/lib/demo/catalogue";
import { HELP_FIRST, advise, needsHelp } from "@/lib/domain/companion";
import { canRemember } from "@/lib/domain/tastes";
import { transition } from "@/lib/domain/transition";

const request = (over: Partial<CompanionRequest> = {}): CompanionRequest => ({
  turns: [{ from: "member", text: "Something calm on Sunday" }], tastes: [], map: true,
  candidates: [{ id: "outing-1", title: "Demo lake loop", facts: "Alone. Walks and parks, HSR Layout, free. 45 minutes." }], ...over,
});
const own = { title: "A slow lake loop", why: "It’s calm and you can go alone.", weigh: "Mornings start early.", id: "outing-1", search: null, area: null };
const map = { title: "Make something", why: "Working with your hands is calming.", weigh: "Classes often need booking.", id: null, search: "pottery class", area: "hsr" };
const said = (over: object = {}) => JSON.stringify({ reply: "Here are two calm ways to spend it.", question: null, choices: [], directions: [own, map], taste: null, ...over });
const answer = (words: string | null, over: Partial<CompanionRequest> = {}) => createCompanion(async () => words)(request(over));

describe("the assistant’s answer", () => {
  it("offers something on familr and something to look for on the map", async () => {
    expect((await answer(said()))?.directions).toEqual([own, map]);
  });
  it("asks one small question, but never with suggestions or once it has asked three", async () => {
    const question = { question: "Alone or with people?", choices: ["Alone", "With people"], directions: [] };
    expect((await answer(said(question)))?.question).toEqual({ text: "Alone or with people?", choices: ["Alone", "With people"] });
    expect((await answer(said({ ...question, directions: [own] })))?.question).toBeNull();
    const turns = Array.from({ length: 7 }, (_, n) => ({ from: n % 2 ? "familr" as const : "member" as const, text: "Demo" }));
    expect(await answer(said(question), { turns })).toBeNull();
  });
  it.each([
    ["an id that isn’t in the list", { ...own, id: "outing-99" }],
    ["a price nobody gave", { ...own, why: "It only costs ₹250." }],
    ["a link", { ...own, why: "See www.demo.example" }],
    ["a map search with a number in it", { ...map, search: "top 10 cafes" }],
    ["neither a place nor a search", { ...map, search: null }],
  ])("drops %s", async (_, direction) => {
    expect((await answer(said({ directions: [direction, own] })))?.directions).toEqual([own]);
    expect(await answer(said({ directions: [direction] }))).toBeNull();
  });
  it("suggests no map search while the map is closed", async () => {
    expect((await answer(said(), { map: false }))?.directions).toEqual([own]);
  });
  it("gives nothing it can’t read, and nothing when Gemini fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await answer("not json")).toBeNull();
    expect(await answer(null)).toBeNull();
    expect(await createCompanion(async () => { throw new Error("Gemini answered 429"); })(request())).toBeNull();
  });
});

describe("someone in danger", () => {
  it.each(["I want to die", "I keep thinking about hurting myself", "my husband hits me", "someone is following me", "I don’t want to be here anymore"])("gets a person’s number and Gemini hears nothing: %s", async (text) => {
    const ask = vi.fn<Ask>();
    expect(await createCompanion(ask)(request({ turns: [{ from: "member", text }] }))).toMatchObject({ reply: HELP_FIRST, directions: [] });
    expect(ask).not.toHaveBeenCalled();
    expect(advise(initialState(), text)).toMatchObject({ reply: HELP_FIRST, directions: [] });
  });
  it("gets only the helplines when Gemini notices it first", async () => {
    expect(await answer(said({ reply: "Please call 14416." }))).toEqual({ reply: HELP_FIRST, question: null, directions: [], taste: null });
  });
  it.each(["I’m dying to try a good dosa", "A walk that won’t kill my knees", "Somewhere to hit a shuttle about"])("doesn’t alarm over everyday words: %s", (text) => expect(needsHelp(text)).toBe(false));
});

describe("what it may remember", () => {
  it("offers a plain taste once", async () => {
    expect((await answer(said({ taste: "Likes making things by hand" })))?.taste).toBe("Likes making things by hand");
    expect((await answer(said({ taste: "Likes making things by hand" }), { tastes: ["Likes making things by hand"] }))?.taste).toBeNull();
  });
  it.each(["Feels lonely on weekends", "Is vegetarian", "Goes to temple on Fridays", "Has diabetes", "Is recently divorced", "Lives at 12 Demo Road"])("never offers: %s", (note) => expect(canRemember(note)).toBe(false));
  it("keeps up to 12, only for a member, and forgets on request", () => {
    const start = initialState();
    const command = { type: "keep-taste", note: " Likes quiet places " } as const;
    expect(transition({ ...start, member: null }, command).ok).toBe(false);
    const kept = transition({ ...start, member: { name: "Asha" } }, command);
    expect(kept.ok && kept.state.tastes).toEqual(["Likes quiet places"]);
    expect(kept.ok && transition(kept.state, { type: "drop-taste", note: "Likes quiet places" })).toMatchObject({ state: { tastes: [] } });
    expect(transition({ ...start, member: { name: "Asha" }, tastes: Array.from({ length: 12 }, (_, n) => `Note ${n}`) }, command).ok).toBe(false);
  });
});

describe("what is sent", () => {
  it("leaves out contact details", async () => {
    expect(hideContacts("Write to demo@example.test or +91 98765 43210, for 4 people at 500")).toBe("Write to [email removed] or [number removed], for 4 people at 500");
    const ask = vi.fn<Ask>(async () => said());
    await createCompanion(ask)(request({ turns: [{ from: "member", text: "Tell demo@example.test" }] }));
    expect(JSON.stringify(ask.mock.calls)).not.toContain("demo@example.test");
  });
  it("accepts only turns that start and end with the member", () => {
    const [me, it] = [{ from: "member", text: "Hi" }, { from: "familr", text: "Alone?" }];
    expect(parseCompanionRequest({ ...request(), turns: [me, it, me] })).not.toBeNull();
    for (const turns of [[], [me, it], [it], [me, me, me], [{ ...me, text: "x".repeat(501) }], Array(9).fill(me)]) expect(parseCompanionRequest({ ...request(), turns })).toBeNull();
    expect(parseCompanionRequest({ ...request(), tastes: Array(13).fill("Demo") })).toBeNull();
  });
  it("puts the key in a header, and reads only a finished answer", async () => {
    const reply = (finishReason: string) => new Response(JSON.stringify({ candidates: [{ finishReason, content: { parts: [{ text: "hidden", thought: true }, { text: "{}" }] } }] }));
    const send = vi.fn<typeof fetch>(async () => reply("STOP"));
    const input = { system: "s", turns: [{ role: "user" as const, text: "t" }], schema: {} };
    expect(await createAsk("test-only", send)(input)).toBe("{}");
    expect(String(send.mock.calls[0]![0])).not.toContain("test-only");
    expect(await createAsk("test-only", async () => reply("SAFETY"))(input)).toBeNull();
    await expect(createAsk("test-only", async () => new Response("", { status: 402 }))(input)).rejects.toThrow("402");
  });
  it("tries again when Gemini is busy, then tries another model", async () => {
    const input = { system: "s", turns: [{ role: "user" as const, text: "t" }], schema: {} };
    const send = vi.fn<typeof fetch>(async (url) => (String(url).includes("3.1") ? new Response(JSON.stringify({ candidates: [{ finishReason: "STOP", content: { parts: [{ text: "{}" }] } }] })) : new Response("", { status: 503 })));
    expect(await createAsk("test-only", send, 0)(input)).toBe("{}");
    expect(send).toHaveBeenCalledTimes(3);
  });
  it("needs both a key and a choice of account", () => {
    expect(geminiMode({ GEMINI_API_KEY: "test-only" })).toBe("off");
    expect(geminiMode({ GEMINI_MODE: "on" })).toBe("off");
    expect(geminiMode({ GEMINI_API_KEY: "test-only", GEMINI_MODE: "test" })).toBe("test");
  });
});
