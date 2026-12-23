import { describe, expect, it, vi } from "vitest";
import { createGuide } from "@/lib/ai/guide";
import type { Ask } from "@/lib/ai/openai";
import { createMember, parseMemberRequest } from "@/lib/ai/member";
import { initialState } from "@/lib/demo/catalogue";
import { INVITATIONS, PERSONAS } from "@/lib/demo/personas";
import { HELP_FIRST } from "@/lib/domain/companion";
import { lookUp, nextStep, shortcut, steps, TOPICS } from "@/lib/domain/guide";
import { openInvitations, readyReply, responder } from "@/lib/domain/practice";
import type { PersonaId } from "@/lib/domain/practice-types";
import { findPlan, seatsLeft } from "@/lib/domain/selectors";
import { openThreads } from "@/lib/domain/social";
import { transition } from "@/lib/domain/transition";
import type { Command, State } from "@/lib/domain/types";
import { parseOwn, send } from "@/lib/live/store";
import { createStore, parseState } from "@/lib/store/store";

const run = (state: State, ...commands: Command[]) => commands.reduce((current, command) => {
  const result = transition(current, command);
  if (!result.ok) throw new Error(result.error.message);
  return result.state;
}, state);
const start = (persona: PersonaId = "student") => run(initialState(), { type: "practise", persona });
const from = (state: State, personId: string) => openInvitations(state).find((each) => each.personId === personId)!;

describe("AI members", () => {
  it.each(Object.keys(PERSONAS) as PersonaId[])("write to %s about plans and people that exist, and that they can still join", (persona) => {
    const state = start(persona);
    expect(openInvitations(state).map(({ kind }) => kind).sort()).toEqual(["hello", "plan"]);
    for (const { personId, planId } of INVITATIONS[persona]) {
      expect(state.people[personId]).toBeDefined();
      if (!planId) continue;
      const plan = findPlan(state, planId)!;
      expect([plan.hostId, ...plan.attendeeIds]).toContain(personId);
    }
    const first = INVITATIONS[persona].find(({ wave, kind }) => wave === "start" && kind === "plan")!;
    expect(seatsLeft(state, findPlan(state, first.planId!)!.stages[0])).toBeGreaterThan(0);
  });
  it("never write outside practice", () => {
    const state = run(initialState(), { type: "register", name: "Asha", adult: true }, { type: "demo-advance" });
    expect(state.invitations).toEqual([]);
    expect(responder(state, "direct-arjun")).toBeNull();
    expect(transition(state, { type: "member-says", key: "direct-arjun", personId: "arjun", body: "Hi" }).ok).toBe(false);
  });
  it("open a conversation on a yes, stay quiet on a no, and write again after either", () => {
    const state = start();
    const yes = run(state, { type: "answer-member", id: from(state, "arjun").id, accept: true });
    expect(openThreads(yes).map(({ key }) => key)).toContain("direct-arjun");
    expect(yes.social.messages["direct-arjun"]).toHaveLength(1);
    const no = run(state, { type: "answer-member", id: from(state, "arjun").id, accept: false });
    expect(openThreads(no).map(({ key }) => key)).not.toContain("direct-arjun");
    for (const next of [yes, no]) expect(from(next, "tara")).toBeDefined();
    expect(transition(yes, { type: "answer-member", id: "invite-1", accept: true }).ok).toBe(false);
  });
  it("book nothing when an invitation is accepted", () => {
    const state = start();
    expect(run(state, { type: "answer-member", id: from(state, "nila").id, accept: true }).stages).toEqual({});
  });
  it("can’t write once they’re blocked", () => {
    const state = run(start(), { type: "block", personId: "arjun" });
    expect(from(state, "arjun")).toBeUndefined();
    expect(transition(state, { type: "member-says", key: "direct-arjun", personId: "arjun", body: "Hi" }).ok).toBe(false);
  });
  it("answer from the plan’s own details, and say what they are", () => {
    const state = start();
    const joined = run(state, { type: "answer-member", id: from(state, "nila").id, accept: true });
    const say = (text: string) => readyReply(joined, "direct-nila", joined.people.nila!, text);
    expect(say("How much is it?")).toContain("₹150");
    expect(say("What should I bring, and how much is it?")).toMatch(/shoes.*₹150/);
    expect(say("When does it start?")).toContain("5");
    expect(say("Are you a real person?")).toContain("AI member");
    expect(say("Yes, I’m in")).toContain("confirm your place");
  });
});

describe("the guide", () => {
  it.each(Object.keys(PERSONAS) as PersonaId[])("takes %s through the whole journey, ticking only what was done", (persona) => {
    let state = start(persona);
    const seen: string[] = [];
    const move = (...commands: Command[]) => { seen.push(nextStep(state)!.id); state = run(state, ...commands); };
    const invite = openInvitations(state).find(({ kind }) => kind === "plan")!;
    const plan = findPlan(state, invite.planId!)!;
    move({ type: "answer-member", id: invite.id, accept: true });
    move({ type: "confirm", stageIds: [plan.stages[0].id] });
    move({ type: "say", key: `direct-${invite.personId}`, body: "What should I bring?" });
    move(shortcut(state, nextStep(state)!)!.command);
    expect(openInvitations(state).some(({ planId }) => planId?.endsWith("-2"))).toBe(true);
    move({ type: "reconnect", planId: plan.id, personIds: [invite.personId] });
    move({ type: "answer-circle", planId: plan.id, join: true });
    const [stage] = plan.stages;
    move({ type: "publish", draft: { title: "Another one", interest: plan.interest, locality: plan.locality, format: "open-plan", stages: [{ ...stage, date: "2027-01-16" }] } });
    expect(seen).toEqual(["invite", "join", "talk", "went", "again", "circle", "host"]);
    expect(nextStep(state)).toBeUndefined();
  });
  it("shows how a waitlist moves", () => {
    const state = run(start("worker"), { type: "answer-member", id: "invite-2", accept: true }, { type: "join-waitlist", stageId: "saturday-badminton-game-1" });
    const step = nextStep(state)!;
    expect(step.id).toBe("join");
    expect(shortcut(state, step)?.command).toEqual({ type: "demo-release-place", stageId: "saturday-badminton-game-1" });
  });
  it("lets a real member go alone, skip a step, and never offers to move time", () => {
    const member = run(initialState(), { type: "register", name: "Asha", adult: true });
    expect(steps(member).map(({ id }) => id)).toEqual(["want", "look", "ask", "join", "went", "again", "circle", "host"]);
    expect(nextStep(run(member, { type: "guide-skip", step: "want" }))?.id).toBe("look");
    const alone = run(member, { type: "log-visit", outingId: member.outings[0]!.id });
    expect(steps(alone).filter(({ done }) => done).map(({ id }) => id)).toEqual(["look", "join", "went"]);
    expect(steps(alone).every((step) => shortcut(alone, step) === null)).toBe(true);
  });
  it.each([
    ["What if a plan is full?", "waitlist"], ["Can I go alone?", "alone"], ["Who can message me?", "message"], ["How do I cancel?", "cancel"],
    ["How do I report someone?", "safety"], ["What does it cost?", "cost"], ["How do I host something?", "host"], ["Who can see my name?", "names"],
  ])("answers “%s”", (question, id) => expect(lookUp(question).topics[0]?.id).toBe(id));
  it("says so when it has no answer", () => expect(lookUp("Will it rain?").answer).toContain("I don’t have an answer"));
});

describe("what’s kept", () => {
  it("practice survives a reload, apart from the prototype’s own progress", () => {
    const kept = new Map<string, string>();
    const storage = () => ({ getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => void kept.set(key, value), removeItem: (key: string) => void kept.delete(key) });
    createStore(storage).dispatch({ type: "register", name: "Asha", adult: true });
    createStore(storage, "practice").dispatch({ type: "practise", persona: "parent" });
    const [own, practice] = [createStore(storage), createStore(storage, "practice")];
    own.load();
    practice.load();
    expect(own.getState()).toMatchObject({ member: { name: "Asha" }, practice: null });
    expect(practice.getState()).toMatchObject({ member: { name: "Sana" }, practice: "parent" });
    expect(openInvitations(practice.getState())).toHaveLength(2);
  });
  it("reads progress saved before the guide existed", () => {
    const { guide: _guide, practice: _practice, invitations: _invitations, ...old } = initialState();
    expect(parseState(JSON.stringify(old))).toEqual(initialState());
  });
  it("keeps the guide in the live version’s browser, and sends nothing of practice", async () => {
    expect(parseOwn('{"guide":{"on":true,"skipped":["ask",5]}}').guide).toEqual({ on: true, skipped: ["ask"] });
    expect(parseOwn('{"guide":"yes"}').guide).toBeNull();
    const client = { rpc: vi.fn(), from: vi.fn() };
    for (const command of [{ type: "practise", persona: "student" }, { type: "answer-member", id: "invite-1", accept: true }, { type: "member-says", key: "direct-arjun", personId: "arjun", body: "Hi" }] as Command[]) {
      expect((await send(client as never, initialState(), command)).error).not.toBeNull();
    }
    expect(client.rpc).not.toHaveBeenCalled();
    expect(client.from).not.toHaveBeenCalled();
  });
});

describe("the AI’s part", () => {
  const guide = (reply: object | string | null) => createGuide(async () => (reply === null || typeof reply === "string" ? reply : JSON.stringify(reply)))("What if it’s full?");
  const lines = [{ from: "newcomer" as const, text: "What should I bring?" }];
  const member = (reply: string, planId: string | null = "easy-badminton-1") => createMember(async () => JSON.stringify({ reply }))({ personId: "nila", planId, lines });

  it("answers only about topics that exist", async () => {
    expect(await guide({ answer: "Join its waitlist.", topics: ["waitlist", "nonsense"] })).toEqual({ answer: "Join its waitlist.", topicIds: ["waitlist"] });
    vi.spyOn(console, "error").mockImplementation(() => {});
    for (const wrong of [{ answer: "It costs ₹999.", topics: ["cost"] }, { answer: "See www.demo.example", topics: [] }, { answer: "", topics: [] }, "not json", null]) expect(await guide(wrong)).toBeNull();
  });
  it("plays a member who can’t invent facts, links or numbers", async () => {
    expect(await member("Bring non-marking shoes. It’s ₹150.")).toEqual({ reply: "Bring non-marking shoes. It’s ₹150." });
    expect(await member("It’s ₹400.")).toBeNull();
    expect(await member("Message me on www.demo.example")).toBeNull();
  });
  it("hears nothing from someone in danger", async () => {
    const ask = vi.fn<Ask>();
    expect(await createGuide(ask)("I want to die")).toEqual({ answer: HELP_FIRST, topicIds: [] });
    expect(await createMember(ask)({ personId: "nila", planId: null, lines: [{ from: "newcomer", text: "I want to die" }] })).toEqual({ help: true });
    expect(ask).not.toHaveBeenCalled();
    expect(await member("Please call 14416.")).toEqual({ help: true });
  });
  it("gets no contact details, and starts with the newcomer’s side", async () => {
    const ask = vi.fn<Ask>(async () => JSON.stringify({ reply: "See you there." }));
    await createMember(ask)({ personId: "nila", planId: null, lines: [{ from: "member", text: "Hi" }, { from: "newcomer", text: "I’m demo@example.test" }] });
    expect(ask.mock.calls[0]![0].turns[0]!.role).toBe("user");
    expect(JSON.stringify(ask.mock.calls)).not.toContain("demo@example.test");
  });
  it("takes only known people, known plans and a last word from the newcomer", () => {
    expect(parseMemberRequest({ personId: "nila", planId: null, lines })).not.toBeNull();
    for (const wrong of [{ personId: "constructor", planId: null, lines }, { personId: "nila", planId: "yours-1", lines }, { personId: "nila", planId: null, lines: [] }, { personId: "nila", planId: null, lines: [{ from: "member", text: "Hi" }] }]) expect(parseMemberRequest(wrong)).toBeNull();
  });
  it("has an answer and a page for every topic", () => {
    expect(new Set(TOPICS.map(({ id }) => id)).size).toBe(TOPICS.length);
    for (const { answer, href } of TOPICS) expect([answer.length > 20, href.startsWith("/")]).toEqual([true, true]);
  });
});
