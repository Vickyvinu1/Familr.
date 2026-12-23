import { dayStatus, dayText } from "./opening";
import { DEMO_BUDDY, DEMO_REQUESTS, REQUEST_PEOPLE } from "@/lib/demo/social";
import { acceptedMembers } from "./practice";
import { attended, attendedPlans, connections, findOuting, findPlan, isPast, stageIsPast } from "./selectors";
import { RULES, type Award, type AwardKind, type DeskItem, type Message, type Post, type Social, type SocialCommand } from "./social-types";
import { addDays, mondayOf } from "./time";
import type { Plan, Result, State } from "./types";

// The demo’s version of the rules in supabase/migrations/2026122306*_product_*.sql.

const fail = (message: string): Result => ({ ok: false, error: { message } });
const WORDS: Partial<Record<SocialCommand["type"], [name: "body" | "details" | "text" | "about", max: number]>> = {
  post: ["body", 1000], reply: ["body", 1000], say: ["body", 1000], "buddy-ask": ["details", 500], "buddy-apply": ["about", 300],
  thank: ["body", 400], feedback: ["body", 400], appeal: ["text", 1000], "creator-apply": ["about", 500], "propose-community": ["about", 200],
};
const cut = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1)}…` : text);

/** Next number for something the visitor made, so ids never repeat */
const nextId = (prefix: string, ids: string[]) =>
  `${prefix}-${Math.max(0, ...ids.map((id) => (id.startsWith(`${prefix}-`) ? Number(id.slice(prefix.length + 1)) || 0 : 0))) + 1}`;

const message = (social: Social, key: string, authorId: string, author: string, body: string, at: string): Social["messages"] => {
  const thread = social.messages[key] ?? [];
  const added: Message = { id: `${key}-${thread.length + 1}`, authorId, author, body, at };
  return { ...social.messages, [key]: [...thread, added] };
};

export const contributions = (social: Social) => social.awards.filter((award) => ["hosted", "helped", "buddied", "sponsored"].includes(award.kind)).length;
export const usableCredits = (state: State) =>
  state.social.awards.reduce((total, award) => total + (award.expiresOn && award.expiresOn >= state.today ? award.left : 0), 0);

/** Conversations open to the member, newest plan first. */
export function openThreads(state: State): Array<{ key: string; title: string; about: string }> {
  const { social } = state;
  const blocked = new Set(social.blocked.map((person) => person.id));
  const plans = [...state.published, ...state.plans].filter((plan) =>
    !plan.cancelled && plan.stages.some((stage) => ["confirmed", "attended"].includes(state.stages[stage.id] ?? ""))
    && addDays(plan.stages.at(-1)!.date, RULES.talkDaysAfterPlan) > state.today);
  return [
    ...social.circles.filter((circle) => circle.status === "joined").map((circle) => ({ key: `circle-${circle.id}`, title: circle.name, about: "Your circle" })),
    ...connections(state).map((person) => ({ key: `direct-${person.id}`, title: person.name, about: "You both said you’d meet again" })),
    ...acceptedMembers(state).map((person) => ({ key: `direct-${person.id}`, title: person.name, about: "An AI member who wrote to you" })),
    ...social.requests.flatMap((request) => (request.status === "matched" && request.person && !blocked.has(request.person.id)
      ? [{ key: `buddy-${request.id}`, title: request.person.name, about: request.role === "asker" ? "Your City Buddy" : "You’re their City Buddy" }] : [])),
    ...plans.map((plan) => ({ key: `plan-${plan.id}`, title: plan.title, about: "Everyone with a place" })),
  ];
}

export function socialTransition(state: State, command: SocialCommand): Result {
  const { social } = state;
  const done = (change: Partial<Social>): Result => ({ ok: true, state: settle({ ...state, social: { ...social, ...change } }) });
  const me = state.member!.name;

  const words = WORDS[command.type];
  let text = "";
  if (words) {
    text = ((command as unknown as Record<string, string>)[words[0]] ?? "").trim();
    if (!text) return fail("Write something first.");
    if (text.length > words[1]) return fail(`Keep it under ${words[1]} characters.`);
  }

  switch (command.type) {
    case "join-community":
    case "leave-community": {
      const joined = command.type === "join-community";
      return done({ communities: social.communities.map((community) => (community.id === command.id && community.joined !== joined
        ? { ...community, joined, members: community.members === null ? null : community.members + (joined ? 1 : -1) } : community)) });
    }
    case "post": {
      if (!isJoined(social, command.communityId)) return fail("Join the community before you post.");
      if (command.kind === "appreciation" && command.anonymous) return fail("A thank-you needs your name on it.");
      const post: Post = {
        id: nextId("mine", social.posts.map(({ id }) => id)), communityId: command.communityId, kind: command.kind, body: text, anonymous: command.anonymous,
        mine: true, authorId: command.anonymous ? "" : "you", author: command.anonymous ? "A member" : me, at: state.today, replies: [],
      };
      return done({ posts: [post, ...social.posts] });
    }
    case "reply": {
      const post = social.posts.find(({ id }) => id === command.postId);
      if (!post || !isJoined(social, post.communityId)) return fail("Join the community before you reply.");
      const reply = { id: nextId("said", social.posts.flatMap((each) => each.replies.map(({ id }) => id))), authorId: "you", author: post.mine && post.anonymous ? "The person who asked" : me, body: text, at: state.today, helpful: false };
      return done({ posts: replacePost(social, post.id, { replies: [...post.replies, reply] }) });
    }
    case "remove":
      return done({ posts: command.kind === "post"
        ? social.posts.filter((post) => post.id !== command.id || !post.mine)
        : social.posts.map((post) => ({ ...post, replies: post.replies.filter((reply) => reply.id !== command.id || reply.authorId !== "you") })) });
    case "mark-helpful": {
      const post = social.posts.find((each) => each.replies.some((reply) => reply.id === command.replyId));
      const reply = post?.replies.find(({ id }) => id === command.replyId);
      if (!post?.mine || reply?.authorId === "you") return fail("Only the person who asked can mark an answer.");
      return done({ posts: replacePost(social, post.id, { replies: post.replies.map((each) => (each === reply ? { ...each, helpful: true } : each)) }) });
    }
    case "propose-community": {
      const name = command.name.trim();
      if (!command.agree) return fail("Agree to look after the community first.");
      if (name.length < 3 || name.length > 60) return fail("Give it a name of 3 to 60 characters.");
      if (!canPropose(state, command.interest, command.locality)) return fail("You can suggest a community after three contributions, or when five people have asked for it.");
      if (social.proposals.some(({ status }) => status === "pending")) return fail("We’re still looking at your last suggestion.");
      if (social.communities.some((community) => community.name.toLowerCase() === name.toLowerCase())) return fail("There’s already a community with that name.");
      const id = nextId("yours", social.proposals.map((proposal) => proposal.id));
      return done({
        proposals: [...social.proposals, { id, name, status: "pending" }],
        communities: social.communities,
        desk: [...social.desk, desk(state, "community", id, `New community: ${name}`, text, command.interest)],
      });
    }
    case "say": {
      if (!openThreads(state).some(({ key }) => key === command.key)) return fail("This conversation isn’t open to you.");
      return done({ messages: message(social, command.key, "you", me, text, state.today) });
    }
    case "read": {
      if (!social.unread[command.key]) return { ok: true, state };
      const { [command.key]: _read, ...unread } = social.unread;
      return done({ unread });
    }
    case "answer-circle": {
      const plan = findPlan(state, command.planId);
      const mutual = state.reconnections[command.planId]?.mutualIds ?? [];
      if (!plan || mutual.length === 0) return fail("A circle starts with at least one mutual connection.");
      const others = social.circles.filter((circle) => circle.planId !== plan.id);
      const declined = social.circlesDeclined.filter((id) => id !== plan.id);
      if (!command.join) return done({ circles: others, circlesDeclined: [...declined, plan.id] });
      const id = `met-${plan.id}`;
      const members = mutual.flatMap((personId) => (state.people[personId] ? [{ id: personId, name: state.people[personId].name, status: "joined" as const }] : []));
      const first = members[0]!;
      const started = Boolean(social.messages[`circle-${id}`]);
      return done({
        circles: [{ id, name: plan.title, planId: plan.id, status: "joined", members, challengeOn: null }, ...others],
        circlesDeclined: declined,
        ...(started ? {} : { messages: message(social, `circle-${id}`, first.id, first.name, "Good to see you here. Same time next week?", state.today), unread: { ...social.unread, [`circle-${id}`]: 1 } }),
      });
    }
    case "start-circle": {
      const name = command.name.trim();
      const known = connections(state);
      const chosen = known.filter((person) => command.personIds.includes(person.id));
      if (!name) return fail("Write something first.");
      if (command.personIds.length === 0) return fail("Choose at least one person.");
      if (chosen.length !== new Set(command.personIds).size || chosen.length > 11) return fail("A circle is for up to 11 people you’re connected with.");
      const id = nextId("own", social.circles.map((circle) => circle.id));
      return done({ circles: [{ id, name: cut(name, 60), planId: null, status: "joined", members: chosen.map((person) => ({ id: person.id, name: person.name, status: "invited" })), challengeOn: null }, ...social.circles] });
    }
    case "answer-invite": {
      const circle = social.circles.find(({ id }) => id === command.circleId);
      if (!circle) return fail("We couldn’t find that circle.");
      return done({
        circles: command.join ? social.circles.map((each) => (each === circle ? { ...each, status: "joined" } : each)) : social.circles.filter((each) => each !== circle),
        circlesDeclined: !command.join && circle.planId ? [...social.circlesDeclined, circle.planId] : social.circlesDeclined,
      });
    }
    case "circle-challenge":
      return done({ circles: social.circles.map((circle) => (circle.id === command.circleId && (!circle.challengeOn || addDays(circle.challengeOn, 30) < state.today) ? { ...circle, challengeOn: state.today } : circle)) });
    case "block": {
      const person = state.people[command.personId];
      if (!person) return fail("We couldn’t find that person.");
      if (social.blocked.some(({ id }) => id === person.id)) return { ok: true, state };
      return done({
        blocked: [...social.blocked, { id: person.id, name: person.name }],
        requests: social.requests.map((request) => (request.person?.id === person.id && ["offered", "matched"].includes(request.status) ? { ...request, status: "ended" } : request)),
      });
    }
    case "unblock":
      return done({ blocked: social.blocked.filter(({ id }) => id !== command.personId) });
    case "report": {
      const found = findReported(state, command.kind, command.id);
      if (!found) return fail("We couldn’t find what you’re reporting.");
      const id = `report/${command.kind}/${command.id}`;
      if (social.desk.some((item) => item.id === id)) return { ok: true, state };
      return done({ desk: [...social.desk, { ...desk(state, "report", id, `Reported ${command.kind}, ${command.reason}`, found.text, command.details.trim()), about: found.about }] });
    }
    case "appeal": {
      const standing = social.standings.find(({ id }) => id === command.id);
      if (standing?.appeal !== "none") return fail("You’ve already appealed this.");
      return done({
        standings: social.standings.map((each) => (each === standing ? { ...each, appeal: "open" } : each)),
        desk: [...social.desk, desk(state, "appeal", standing.id, `Appeal against a ${standing.level}`, text, standing.reason)],
      });
    }
    case "buddy-apply": {
      if (!command.agree) return fail("Agree to the buddy promise first.");
      if (!command.topics.length || !command.localities.length || !command.slots.length) return fail("Choose at least one topic, area and time.");
      const { topics, localities, slots } = command;
      if (social.buddy) return done({ buddy: { ...social.buddy, topics, localities, slots, about: text } });
      return done({
        buddy: { status: "pending", paused: false, topics, localities, slots, about: text },
        desk: [...social.desk, desk(state, "buddy", "buddy", "City Buddy application", text, `Topics: ${topics.join(", ")}`)],
      });
    }
    case "buddy-pause":
      return done({ buddy: social.buddy && { ...social.buddy, paused: command.paused } });
    case "buddy-ask": {
      if (social.requests.filter((request) => request.role === "asker" && isActive(request.status)).length >= RULES.activeBuddyRequests) {
        return fail("You have two requests open. Close one before you ask again.");
      }
      const { topic, locality, slot } = command;
      return done({ requests: [{ id: nextId("ask", social.requests.map(({ id }) => id)), topic, locality, slot, details: text, at: state.today, status: "open", role: "asker", person: null }, ...social.requests] });
    }
    case "buddy-offer": {
      const request = social.openRequests.find(({ id }) => id === command.id);
      if (!request || social.buddy?.status !== "approved") return fail("Someone else is already helping with this one.");
      return done({
        openRequests: social.openRequests.filter((each) => each !== request),
        requests: [{ ...request, status: "offered", role: "buddy", person: null }, ...social.requests],
      });
    }
    case "buddy-answer": {
      const request = social.requests.find(({ id }) => id === command.id);
      if (request?.role !== "asker" || request.status !== "offered" || !request.person) return fail("This offer has gone.");
      if (!command.accept) return done({ requests: withRequest(social, request.id, { status: "open", person: null }) });
      const key = `buddy-${request.id}`;
      return done({
        requests: withRequest(social, request.id, { status: "matched" }),
        messages: message(social, key, request.person.id, request.person.name, "Hello! Happy to help with this. When are you free this week?", state.today),
        unread: { ...social.unread, [key]: 1 },
      });
    }
    case "buddy-close": {
      const request = social.requests.find(({ id }) => id === command.id);
      if (!request || !isActive(request.status)) return fail("This request is already closed.");
      if (request.role === "buddy") return done({ requests: withRequest(social, request.id, { status: "ended" }) });
      if (command.outcome === "resolved" && request.status !== "matched") return fail("That can’t be done for this request.");
      if (command.outcome === "resolved" || command.outcome === "withdrawn") return done({ requests: withRequest(social, request.id, { status: command.outcome }) });
      const { [`buddy-${request.id}`]: _gone, ...messages } = social.messages;
      return done({ messages, requests: withRequest(social, request.id, { status: "open", person: null, at: state.today }) });
    }
    case "thank":
    case "feedback": {
      const plan = findPlan(state, command.planId);
      if (!plan || !attended(state, plan)) return fail("Only people who took part can do this.");
      if (command.type === "feedback") {
        if (plan.hostId === "you") return fail("This is for people you didn’t host.");
        return done({ feedbackGiven: [...new Set([...social.feedbackGiven, plan.id])] });
      }
      if (![plan.hostId, ...plan.attendeeIds].includes(command.personId) || command.personId === "you") return fail("Choose someone who took part.");
      return done({ thanked: [...new Set([...social.thanked, `${plan.id}/${command.personId}`])] });
    }
    case "mark-absent": {
      const plan = state.published.find(({ id }) => id === command.planId);
      if (!plan || !isPast(state, plan) || addDays(plan.stages.at(-1)!.date, 7) < state.today) return fail("Hosts can do this for a week after the plan.");
      return done({ markedAbsent: [...new Set([...social.markedAbsent, `${plan.id}/${command.personId}`])] });
    }
    case "dispute-absence":
      return done({ absences: social.absences.filter((id) => id !== command.planId) });
    case "plan-outing": {
      const outing = findOuting(state, command.outingId);
      if (!outing) return fail("We couldn’t find that.");
      if (command.date < state.today || command.date > addDays(state.today, 28)) return fail("Choose a date in the next four weeks.");
      if (dayStatus(outing, command.date).status === "closed") return fail(`${dayText(outing, command.date)} Choose another day.`);
      if (social.intentions.some((each) => each.outingId === command.outingId && each.date === command.date)) return { ok: true, state };
      return done({ intentions: [...social.intentions, { outingId: command.outingId, date: command.date }].sort((a, b) => a.date.localeCompare(b.date)) });
    }
    case "unplan-outing":
      return done({ intentions: social.intentions.filter((each) => each.outingId !== command.outingId || each.date !== command.date) });
    case "save-settings": {
      if (command.about.trim().length > 80) return fail("Keep it under 80 characters.");
      return done({ settings: { ...social.settings, about: command.about.trim(), suggestions: command.suggestions, motivation: command.motivation } });
    }
    case "take-challenge":
      return done({ settings: { ...social.settings, challenge: command.challenge, challengeOn: command.challenge ? state.today : null } });
    case "redeem": {
      const benefit = social.benefits.find(({ id }) => id === command.benefitId);
      if (!benefit || benefit.left < 1) return fail("This one has run out.");
      const change: Partial<Social> = {
        benefits: social.benefits.map((each) => (each === benefit ? { ...each, left: each.left - 1 } : each)),
        redemptions: [{ id: nextId("code", social.redemptions.map(({ id }) => id)), title: benefit.title, partner: benefit.partner, code: `DEMO${String(1000 + social.redemptions.length * 37)}`, on: state.today }, ...social.redemptions],
      };
      if (command.fromPool) {
        if (!social.poolOpen) return fail("Pay It Forward is for new members, once a month.");
        if (social.pool < benefit.credits) return fail("There isn’t enough in Pay It Forward for this one yet.");
        return done({ ...change, pool: social.pool - benefit.credits, poolOpen: false });
      }
      const awards = spend(state, benefit.credits);
      return awards ? done({ ...change, awards }) : fail("You don’t have enough credits for that yet.");
    }
    case "donate": {
      if (!Number.isInteger(command.credits) || command.credits < 1) return fail("Enter how many credits to give.");
      const awards = spend(state, command.credits);
      return awards ? done({ awards, pool: social.pool + command.credits }) : fail("You don’t have enough credits for that yet.");
    }
    case "creator-apply": {
      const skill = command.skill.trim();
      if (!command.agree) return fail("Agree to the creator terms first.");
      if (!skill) return fail("Say what you’d teach or host.");
      if (social.creator) return { ok: true, state };
      return done({ creator: { status: "pending", skill, about: text }, desk: [...social.desk, desk(state, "creator", "creator", "Creator application", text, skill)] });
    }
    case "desk-decide":
      return done(decide(state, command.id, command.decision));
  }
}

const isJoined = (social: Social, id: string) => social.communities.some((community) => community.id === id && community.joined);
const isActive = (status: Social["requests"][number]["status"]) => ["open", "offered", "matched"].includes(status);
const replacePost = (social: Social, id: string, change: Partial<Post>) => social.posts.map((post) => (post.id === id ? { ...post, ...change } : post));
const withRequest = (social: Social, id: string, change: Partial<Social["requests"][number]>) => social.requests.map((request) => (request.id === id ? { ...request, ...change } : request));
const desk = (state: State, item: DeskItem["item"], id: string, title: string, text: string, details: string): DeskItem =>
  ({ item, id, title, text, about: state.member?.name ?? "", details, history: 0, at: state.today });

export function canPropose(state: State, interest: string, locality: string | null): boolean {
  const wanted = [...state.requests, ...(state.account === undefined ? state.demand.map((entry) => ({ ...entry, count: 1 })) : [])]
    .filter((entry) => entry.interest === interest && (!locality || entry.locality === locality))
    .reduce((total, entry) => total + (entry.count ?? 0), 0);
  return contributions(state.social) >= RULES.contributionsToPropose || wanted >= 5;
}

function findReported(state: State, kind: string, id: string): { text: string; about: string } | null {
  const { posts, messages } = state.social;
  if (kind === "post") { const post = posts.find((each) => each.id === id && !each.mine); return post ? { text: post.body, about: post.author } : null; }
  if (kind === "reply") { const reply = posts.flatMap(({ replies }) => replies).find((each) => each.id === id && each.authorId !== "you"); return reply ? { text: reply.body, about: reply.author } : null; }
  if (kind === "message") { const found = Object.values(messages).flat().find((each) => each.id === id && each.authorId !== "you"); return found ? { text: found.body, about: found.author } : null; }
  if (kind === "plan") { const plan = state.plans.find((each) => each.id === id); return plan ? { text: plan.title, about: state.people[plan.hostId]?.name ?? "" } : null; }
  const person = state.people[id];
  return person ? { text: "Report about a person", about: person.name } : null;
}

function spend(state: State, credits: number): Award[] | null {
  if (usableCredits(state) < credits) return null;
  let need = credits;
  const spent = new Map<string, number>();
  // What expires first is spent first
  for (const award of [...state.social.awards].filter((each) => each.left > 0 && each.expiresOn! >= state.today).sort((a, b) => a.expiresOn!.localeCompare(b.expiresOn!))) {
    const part = Math.min(need, award.left);
    spent.set(award.id, part);
    need -= part;
  }
  return state.social.awards.map((award) => ({ ...award, left: award.left - (spent.get(award.id) ?? 0) }));
}

function decide(state: State, id: string, decision: string): Partial<Social> {
  const { social } = state;
  const item = social.desk.find((each) => each.id === id);
  if (!item) return {};
  const rest = { desk: social.desk.filter((each) => each !== item) };
  const status = decision === "approve" ? "approved" as const : "declined" as const;
  if (item.item === "report") {
    const [, kind, target] = id.split("/");
    if (decision === "dismiss" || !target) return rest;
    if (kind === "message") return { ...rest, messages: Object.fromEntries(Object.entries(social.messages).map(([key, thread]) => [key, thread.filter((each) => each.id !== target)])) };
    return { ...rest, posts: social.posts.filter((post) => post.id !== target).map((post) => ({ ...post, replies: post.replies.filter((reply) => reply.id !== target) })) };
  }
  if (item.item === "appeal") return { ...rest, standings: social.standings.map((each) => (each.id === id ? { ...each, appeal: decision === "lift" ? "lifted" : "upheld" } : each)) };
  if (item.item === "buddy" && social.buddy) return { ...rest, buddy: { ...social.buddy, status }, openRequests: status === "approved" ? DEMO_REQUESTS : [] };
  if (item.item === "creator" && social.creator && id === "creator") return { ...rest, creator: { ...social.creator, status } };
  if (item.item === "community") {
    const name = social.proposals.find((proposal) => proposal.id === id)?.name ?? "";
    return {
      ...rest,
      proposals: social.proposals.map((proposal) => (proposal.id === id ? { ...proposal, status } : proposal)),
      communities: status === "approved" ? [...social.communities, { id, name, about: item.text, interest: null, locality: null, members: null, joined: true, thanks: null }] : social.communities,
    };
  }
  return rest;
}

/** Turns what has happened into XP and credits, once each. */
export function settle(state: State): State {
  const { awards, posts, requests, markedAbsent } = state.social;
  const known = new Set(awards.map(({ id }) => id));
  const added: Award[] = [];
  const give = (kind: AwardKind, ref: string, credits = 0) => {
    const id = `${kind}/${ref}`;
    if (known.has(id)) return;
    known.add(id);
    added.push({ id, kind, xp: RULES.xp[kind], credits, left: credits, on: state.today, expiresOn: credits ? addDays(state.today, RULES.creditDays) : null });
  };
  for (const [outingId, dates] of Object.entries(state.visits)) dates.forEach((date) => give("solo", `${outingId}/${date}`));
  attendedPlans(state).filter((plan) => plan.hostId !== "you").forEach((plan) => give("took-part", plan.id));
  const taken = [...awards, ...added].filter(({ kind }) => kind === "took-part").length;
  RULES.milestones.filter((goal) => taken >= goal).forEach((goal) => give("milestone", String(goal), RULES.milestoneCredits));

  const monday = mondayOf(state.today);
  const contribute = (kind: AwardKind, ref: string) => {
    const credited = [...awards, ...added].filter((award) => award.kind !== "milestone" && award.credits > 0 && award.on >= monday).length;
    give(kind, ref, credited < RULES.creditedPerWeek ? RULES.contributionCredits : 0);
  };
  const month = state.today.slice(0, 7);
  for (const plan of state.published.filter((each) => isPast(state, each))) {
    const came = plan.attendeeIds.some((id) => !markedAbsent.includes(`${plan.id}/${id}`));
    if (came && plan.format !== "paid") contribute("hosted", plan.id);
    if (came && plan.format === "paid" && plan.freePlaces) contribute("sponsored", plan.id);
  }
  for (const post of posts) if (post.replies.some((reply) => reply.authorId === "you" && reply.helpful) && !post.mine) contribute("helped", `${post.authorId || post.id}/${month}`);
  for (const request of requests) if (request.role === "buddy" && request.status === "resolved") contribute("buddied", `${request.person?.id}/${month}`);
  return added.length ? { ...state, social: { ...state.social, awards: [...awards, ...added] } } : state;
}

/** A real park, so nothing made up is said about anyone’s business */
const DEMO_TIP = { id: "osm-w22895320", note: "Demo note: my favourite slow walk." };
const GUESTS = ["nila", "dev", "tara"];

/** While the demo skips ahead, other fictional people answer, join and turn up. */
export function advanceSocial(before: State, next: State): State {
  const { social } = next;
  if (!next.member) return next;
  const at = next.today;
  const reply = (post: Post) => ({ id: nextId("back", social.posts.flatMap((each) => each.replies.map(({ id }) => id))) + post.id, authorId: "arjun", author: "Arjun", body: "I had the same question last month. Come along on Saturday and I’ll show you.", at, helpful: false });
  const published = next.published.map((plan): Plan => {
    if (plan.attendeeIds.length || stageIsPast(before, plan.stages[0])) return plan;
    const circle = social.circles.find(({ id }) => id === plan.circleId);
    const coming = (circle ? circle.members.map(({ id }) => id) : GUESTS).slice(0, Math.min(...plan.stages.map((stage) => stage.capacity)) - 1);
    const [first, ...rest] = plan.stages.map((stage) => ({ ...stage, taken: coming.length }));
    return { ...plan, attendeeIds: coming, stages: [first!, ...rest] };
  });
  let messages = social.messages;
  const unread = { ...social.unread };
  const say = (key: string, person: { id: string; name: string }, body: string) => {
    messages = message({ ...social, messages }, key, person.id, person.name, body, at);
    unread[key] = (unread[key] ?? 0) + 1;
  };
  const circles = social.circles.map((circle) => {
    const invited = circle.members.filter(({ status }) => status === "invited");
    if (invited[0]) say(`circle-${circle.id}`, invited[0], "Thanks for starting this. I’m in.");
    return invited.length ? { ...circle, members: circle.members.map((member) => ({ ...member, status: "joined" as const })) } : circle;
  });
  // Once someone is in a circle, they recommend it one place
  const tips = circles.flatMap((circle) => {
    const by = circle.status === "joined" && !next.tips.some((tip) => tip.by && tip.circleId === circle.id) ? circle.members.find(({ status }) => status === "joined") : undefined;
    return by ? [{ circleId: circle.id, ...DEMO_TIP, by: { id: by.id, name: by.name } }] : [];
  });
  const requests = social.requests.map((request) => {
    if (request.role === "asker" && request.status === "open") return { ...request, status: "offered" as const, person: DEMO_BUDDY };
    const person = REQUEST_PEOPLE[request.id];
    if (request.role !== "buddy" || !person) return request;
    if (request.status === "offered") {
      say(`buddy-${request.id}`, person, "Thank you for offering. Could we talk on Wednesday evening?");
      return { ...request, status: "matched" as const, person: { ...person, about: "" } };
    }
    return request.status === "matched" ? { ...request, status: "resolved" as const } : request;
  });
  const hosted = published.find((plan) => isPast(next, plan) && !isPast(before, plan) && plan.attendeeIds.length);
  const thanks = hosted ? next.people[hosted.attendeeIds[0]!] : undefined;
  let state: State = {
    ...next,
    published,
    tips: [...tips, ...next.tips],
    social: {
      ...social, circles, requests, messages, unread,
      posts: social.posts.map((post) => (post.mine
        ? post.replies.length || post.kind === "appreciation" ? post : { ...post, replies: [reply(post)] }
        : { ...post, replies: post.replies.map((each) => (each.authorId === "you" ? { ...each, helpful: true } : each)) })),
      intentions: social.intentions.filter(({ date }) => date >= at),
      notes: hosted && thanks ? [{ id: `n-${hosted.id}`, kind: "appreciation", from: thanks.name, body: "Thank you for organising. It was easy to turn up alone.", planTitle: hosted.title, at }, ...social.notes] : social.notes,
    },
  };
  // The team looks at everything the visitor sent
  for (const item of state.social.desk.filter((each) => each.item !== "report" && each.about === state.member!.name)) {
    state = { ...state, social: { ...state.social, ...decide(state, item.id, item.item === "appeal" ? "lift" : "approve") } };
  }
  return settle(state);
}
