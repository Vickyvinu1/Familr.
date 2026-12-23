import { describe, expect, it } from "vitest";
import { initialState } from "@/lib/demo/catalogue";
import { openThreads, usableCredits } from "@/lib/domain/social";
import type { SocialCommand } from "@/lib/domain/social-types";
import { transition } from "@/lib/domain/transition";
import type { Command, PlanDraft, State } from "@/lib/domain/types";

const breakfast = "saturday-badminton-breakfast-1";
const plan = "saturday-badminton-1";
function run(state: State, ...commands: Command[]): State {
  return commands.reduce((current, command) => {
    const result = transition(current, command);
    if (!result.ok) throw new Error(`${command.type}: ${result.error.message}`);
    return result.state;
  }, state);
}
const refusal = (state: State, command: Command) => {
  const result = transition(state, command);
  return result.ok ? "allowed" : result.error.message;
};
const skip: Command = { type: "demo-advance" };
const member = () => run(initialState(), { type: "register", name: "Asha", adult: true });
const met = () => run(member(), { type: "confirm", stageIds: [breakfast] }, skip, { type: "reconnect", planId: plan, personIds: ["arjun", "nila"] });
const draft = (over: Partial<PlanDraft> = {}): PlanDraft => ({
  title: "Doubles", interest: "badminton", locality: "hsr", format: "open-plan",
  stages: [{ title: "Badminton", date: "2027-01-13", start: "19:00", end: "20:00", venue: "Demo hall", cost: { kind: "free" }, capacity: 4 }], ...over,
});
const ask: SocialCommand = { type: "buddy-ask", topic: "transport", locality: "hsr", slot: "weekday-evening", details: "Getting to work" };

describe("communities", () => {
  const joined = () => run(member(), { type: "join-community", id: "new" });
  const post: Command = { type: "post", communityId: "new", kind: "question", body: "Which bus?", anonymous: true };
  it("need membership to post, and hide who asked anonymously", () => {
    expect(refusal(member(), post)).toMatch(/join the community/i);
    expect(run(joined(), post).social.posts[0]).toMatchObject({ mine: true, authorId: "", author: "A member" });
    expect(refusal(joined(), { type: "post", communityId: "new", kind: "appreciation", body: "Thanks", anonymous: true })).toMatch(/your name/i);
    expect(refusal(joined(), { ...post, body: "  " } as Command)).toMatch(/write something/i);
  });
  it("reward an answer someone found helpful once a month, whoever they are", () => {
    const state = run(joined(), { type: "reply", postId: "p-1", body: "The card" }, { type: "reply", postId: "p-1", body: "Really" }, skip);
    expect(state.social.awards.filter(({ kind }) => kind === "helped")).toHaveLength(1);
  });
  it("only let the person who asked mark an answer", () => {
    expect(refusal(joined(), { type: "mark-helpful", replyId: "r-2" })).toMatch(/who asked/i);
    const answered = run(joined(), post, skip);
    const reply = answered.social.posts[0]!.replies[0]!;
    expect(run(answered, { type: "mark-helpful", replyId: reply.id }).social.posts[0]!.replies[0]!.helpful).toBe(true);
  });
  it("can be suggested when enough people have asked, and open after a check", () => {
    const suggest: Command = { type: "propose-community", name: "HSR shuttlers", about: "Local games", interest: "badminton", locality: "hsr", agree: true };
    expect(refusal(member(), { ...suggest, interest: "walks", locality: null } as Command)).toMatch(/three contributions/i);
    const state = run(member(), suggest);
    expect(state.social.communities.some(({ name }) => name === "HSR shuttlers")).toBe(false);
    expect(run(state, skip).social.communities.some(({ name, joined: mine }) => name === "HSR shuttlers" && mine)).toBe(true);
  });
});

describe("circles and conversations", () => {
  it("open only between people who are connected or share a plan", () => {
    expect(openThreads(member())).toEqual([]);
    expect(refusal(member(), { type: "say", key: "direct-arjun", body: "Hi" })).toMatch(/isn’t open/i);
    expect(openThreads(met()).map(({ key }) => key)).toEqual(["direct-arjun", "direct-nila", `plan-${plan}`]);
    expect(refusal(met(), { type: "say", key: "direct-farah", body: "Hi" })).toMatch(/isn’t open/i);
  });
  it("close the plan’s conversation a week later", () => {
    expect(openThreads(run(met(), skip)).some(({ key }) => key.startsWith("plan-"))).toBe(false);
  });
  it("invite connections only, who answer for themselves", () => {
    expect(refusal(met(), { type: "start-circle", name: "Us", personIds: ["farah"] })).toMatch(/connected with/i);
    const state = run(met(), { type: "start-circle", name: "Us", personIds: ["nila"] });
    expect(state.social.circles[0]!.members[0]!.status).toBe("invited");
    expect(run(state, skip).social.circles[0]!.members[0]!.status).toBe("joined");
  });
  it("keep a circle’s plan and its guests to that circle", () => {
    const circle = run(met(), { type: "start-circle", name: "Us", personIds: ["nila"] });
    const state = run(circle, { type: "publish", draft: draft({ circleId: circle.social.circles[0]!.id }) }, skip);
    expect(state.published[0]!.attendeeIds).toEqual(["nila"]);
  });
});

describe("blocking", () => {
  it("ends the connection and its conversation, and can be undone", () => {
    const blocked = run(met(), { type: "block", personId: "arjun" });
    expect(openThreads(blocked).map(({ key }) => key)).not.toContain("direct-arjun");
    expect(openThreads(run(blocked, { type: "unblock", personId: "arjun" })).map(({ key }) => key)).toContain("direct-arjun");
  });
});

describe("reports", () => {
  it("reach the safety desk once, and removing takes the post away", () => {
    const report: Command = { type: "report", kind: "post", id: "p-4", reason: "selling", details: "" };
    const state = run(member(), report, report);
    const item = state.social.desk.find(({ id }) => id === "report/post/p-4")!;
    expect(state.social.desk.filter(({ id }) => id === item.id)).toHaveLength(1);
    const after = run(state, { type: "desk-decide", item: "report", id: item.id, decision: "remove" });
    expect(after.social.posts.some(({ id }) => id === "p-4")).toBe(false);
  });
});

describe("City Buddy", () => {
  it("needs a yes from both people before they can talk", () => {
    const offered = run(member(), ask, skip);
    expect(offered.social.requests[0]).toMatchObject({ status: "offered", person: { name: "Imran" } });
    expect(openThreads(offered)).toEqual([]);
    const id = offered.social.requests[0]!.id;
    const matched = run(offered, { type: "buddy-answer", id, accept: true });
    expect(openThreads(matched).map(({ key }) => key)).toEqual([`buddy-${id}`]);
    expect(run(offered, { type: "buddy-answer", id, accept: false }).social.requests[0]).toMatchObject({ status: "open", person: null });
    expect(run(matched, { type: "buddy-close", id, outcome: "rematch" }).social.requests[0]).toMatchObject({ status: "open", person: null });
  });
  it("allows two requests at a time", () => {
    expect(refusal(run(member(), ask, ask), ask)).toMatch(/two requests/i);
  });
  it("shows requests to approved buddies only, without a name until both agree", () => {
    const apply: Command = { type: "buddy-apply", topics: ["transport"], localities: ["hsr"], slots: ["weekday-evening"], about: "Here for years", agree: true };
    expect(refusal(member(), { ...apply, agree: false } as Command)).toMatch(/promise/i);
    const pending = run(member(), apply);
    expect(pending.social.openRequests).toEqual([]);
    const approved = run(pending, skip);
    const offered = run(approved, { type: "buddy-offer", id: "q-dev" });
    expect(offered.social.requests[0]!.person).toBeNull();
    const helped = run(offered, skip, skip);
    expect(helped.social.awards.filter(({ kind }) => kind === "buddied")).toHaveLength(1);
  });
});

describe("rewards", () => {
  it("give XP for taking part and credits at milestones, once", () => {
    const state = met();
    expect(state.social.awards.map(({ kind, xp, credits }) => [kind, xp, credits])).toEqual([["took-part", 10, 0], ["milestone", 0, 10]]);
    expect(usableCredits(run(state, skip))).toBe(10);
  });
  it("can’t be spent twice, or below zero", () => {
    expect(refusal(met(), { type: "redeem", benefitId: "b-1", fromPool: false })).toMatch(/enough credits/i);
    expect(refusal(met(), { type: "donate", credits: 0 })).toMatch(/how many/i);
    const given = run(met(), { type: "donate", credits: 10 });
    expect([usableCredits(given), given.social.pool]).toEqual([0, 70]);
    expect(refusal(given, { type: "donate", credits: 1 })).toMatch(/enough credits/i);
  });
  it("cover a new member’s first benefit from Pay It Forward, once", () => {
    const state = run(member(), { type: "redeem", benefitId: "b-1", fromPool: true });
    expect(state.social).toMatchObject({ pool: 40, poolOpen: false, redemptions: [{ title: "A filter coffee" }] });
    expect(refusal(state, { type: "redeem", benefitId: "b-1", fromPool: true })).toMatch(/once a month/i);
  });
  it("count hosting when someone came", () => {
    const state = run(member(), { type: "publish", draft: draft() }, skip, skip);
    expect(state.social.awards.filter(({ kind }) => kind === "hosted")).toMatchObject([{ xp: 20, credits: 10 }]);
    expect(state.social.notes[0]?.kind).toBe("appreciation");
  });
});

describe("paid experiences", () => {
  const paid = () => draft({ format: "paid", freePlaces: 1, stages: [{ ...draft().stages[0], cost: { kind: "price", amount: 900 } }] });
  it("need a verified creator, and nobody else sets a price", () => {
    expect(refusal(member(), { type: "publish", draft: paid() })).toMatch(/verified creator/i);
    expect(refusal(member(), { type: "publish", draft: { ...paid(), format: "open-plan" } })).toMatch(/actual costs/i);
    const creator = run(member(), { type: "creator-apply", skill: "Printing", about: "Six years", agree: true }, skip);
    expect(run(creator, { type: "publish", draft: paid() }).published[0]).toMatchObject({ format: "paid", freePlaces: 1 });
  });
  it("offer a free place that is recorded as one", () => {
    const stageIds = ["block-printing-table-1"];
    expect(run(member(), { type: "confirm", stageIds, free: true }).social.freeStages).toEqual(stageIds);
    expect(refusal(member(), { type: "confirm", stageIds: [breakfast], free: true })).toMatch(/free places/i);
  });
});

describe("weekly plans", () => {
  it("repeat for up to four weeks, each with its own places", () => {
    const state = run(member(), { type: "publish", draft: draft({ weeks: 3 }) });
    expect(state.published.map(({ stages }) => stages[0].date)).toEqual(["2027-01-13", "2027-01-20", "2027-01-27"]);
  });
  it("hold outings the member means to do, without repeating them", () => {
    const go: Command = { type: "plan-outing", outingId: "lake-lap", date: "2027-01-09" };
    expect(run(member(), go, go).social.intentions).toHaveLength(1);
    expect(refusal(member(), { ...go, date: "2026-12-01" } as Command)).toMatch(/four weeks/i);
    expect(run(member(), go, skip).social.intentions).toEqual([]);
  });
});
