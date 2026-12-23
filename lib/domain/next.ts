import { factLine, lookingFor, search, shortCost } from "./fit";
import { canGo, dayStatus, dayText, nextOpenDay } from "./opening";
import { ahead, type Ahead } from "./progress";
import { attendedPlans, findOuting, peopleAt, seatsLeft, stageIsPast } from "./selectors";
import { repeatHref } from "./repeat";
import { addDays, formatRange, formatShortDate, instantOf } from "./time";
import type { Interest, Outing, Plan, Preferences, State } from "./types";
import { quietSince } from "./week";

/** What Home puts first, and up to two more. Later kinds only lead when there’s nothing of an earlier one. */
export type ActionKind = "change" | "upcoming" | "recent" | "returning" | "match" | "none" | "related" | "help";
export type Action = {
  /** Also the name it’s put away under */
  key: string;
  kind: ActionKind;
  title: string;
  text: string;
  href: string;
  link: string;
  item?: Plan | Outing;
  /** The card for something already in someone’s week */
  ahead?: Ahead;
  /** An offer’s last moment */
  deadline?: string;
  dismissible?: boolean;
};
export type Next = { lead: Action; more: Action[] };

const RECENT_DAYS = 10;
const lowerFirst = (text: string) => (/^(Saturday|Sunday)/.test(text) ? text : text.charAt(0).toLowerCase() + text.slice(1));

/** Offers that run out, plans called off and days a place turns out to be shut, soonest first */
function changes(state: State): Action[] {
  const now = instantOf(state.today, state.time);
  const found: Array<Action & { due: number }> = [];
  for (const { plan, date, status, outing } of ahead(state)) {
    if (plan && status === "cancelled") {
      found.push({ due: instantOf(date, plan.stages[0].start), key: `cancelled-${plan.id}`, kind: "change", item: plan, title: `${plan.title} is off`, text: `The host cancelled ${formatShortDate(date)}. You don’t need to do anything.`, href: `/explore?interest=${plan.interest}`, link: "Find something else", dismissible: true });
    }
    for (const stage of plan && status !== "cancelled" ? plan.stages : []) {
      const ends = state.offerEnds[stage.id];
      const due = ends ? Date.parse(ends) : instantOf(stage.date, stage.start);
      if (state.stages[stage.id] !== "offered" || due <= now) continue;
      found.push({ due, key: `offer-${stage.id}`, kind: "change", item: plan!, title: `A place opened in ${lowerFirst(plan!.title)}`, text: `${stage.title}, ${formatShortDate(stage.date)}, ${formatRange(stage.start, stage.end)}. It’s yours only if you confirm.`, href: `/plans/${plan!.id}`, link: "Look at the offer", ...(ends ? { deadline: ends } : {}) });
    }
    if (outing && dayStatus(outing, date).status === "closed") {
      const other = nextOpenDay(outing, state, addDays(date, 1)) ?? nextOpenDay(outing, state);
      found.push({ due: instantOf(date, outing.bestFrom), key: `closed-${outing.id}-${date}`, kind: "change", item: outing, title: `${outing.title} needs another day`, text: `${dayText(outing, date)}${other ? ` ${formatShortDate(other)} could work.` : ""}`, href: `/plans/${outing.id}`, link: "Choose another day" });
    }
  }
  return found.sort((a, b) => a.due - b.due).map(({ due: _due, ...action }) => action);
}

/** Something that follows what someone has already said yes to, such as breakfast after a game */
function related(state: State): Action[] {
  if (state.preferences.company === "alone") return [];
  return ahead(state).flatMap(({ plan, status }): Action[] => {
    if (!plan || status !== "confirmed" || plan.hostId === "you") return [];
    const stage = plan.stages.slice(1).find((each) => !state.stages[each.id] && !stageIsPast(state, each) && seatsLeft(state, each) > 0);
    const main = plan.stages[0];
    if (!stage || state.stages[main.id] !== "confirmed") return [];
    const extra = stage.cost.kind === "free" ? "It costs nothing extra." : `It adds ${shortCost(stage.cost)}.`;
    return [{ key: `related-${stage.id}`, kind: "related", item: plan, title: `Stay for ${lowerFirst(stage.title)}?`, text: `After ${lowerFirst(main.title)} on ${formatShortDate(stage.date)}, ${formatRange(stage.start, stage.end)}. ${extra}`, href: `/plans/${plan.id}`, link: `Add ${lowerFirst(stage.title)}`, dismissible: true }];
  });
}

function recent(state: State): Action[] {
  const since = addDays(state.today, -RECENT_DAYS);
  const plans = attendedPlans(state).filter((plan) => plan.stages[0].date >= since).map((plan): Action & { on: string } => {
    const ask = !state.reconnections[plan.id] && peopleAt(state, plan).length > 0;
    const base = { on: plan.stages[0].date, key: `recent-${plan.id}`, kind: "recent" as const, item: plan, dismissible: true };
    return ask
      ? { ...base, title: `How was ${lowerFirst(plan.title)}?`, text: "You can say privately who you’d meet again.", href: `/plans/${plan.id}`, link: "Answer or skip" }
      : { ...base, title: "Good enough to do again?", text: `You went to ${lowerFirst(plan.title)} on ${formatShortDate(plan.stages[0].date)}.`, href: repeatHref(state, plan), link: "Do this again" };
  });
  const visits = Object.entries(state.visits).flatMap(([id, dates]): Array<Action & { on: string }> => {
    const outing = findOuting(state, id);
    const on = [...dates].sort().at(-1)!;
    if (!outing || on < since || on === state.today || state.social.intentions.some(({ outingId, date }) => outingId === id && date >= state.today)) return [];
    return [{ on, key: `recent-${id}-${on}`, kind: "recent", item: outing, title: `Go back to ${lowerFirst(outing.title)}?`, text: dates.length === 1 ? "You’ve been once. The second time is when a place starts to feel familiar." : `You’ve been ${dates.length === 2 ? "twice" : `${dates.length} times`}.`, href: `/plans/${id}`, link: "Pick a day", dismissible: true }];
  });
  return [...plans, ...visits].sort((a, b) => b.on.localeCompare(a.on)).map(({ on: _on, ...action }) => action);
}

function returning(state: State): Action[] {
  const last = quietSince(state);
  return last ? [{ key: `quiet-${last.href}`, kind: "returning", title: `It’s been a while since ${lowerFirst(last.title)}`, text: "Fancy that again, or has what you enjoy changed?", href: last.href, link: "Do it again", dismissible: true }] : [];
}

const HELP: Action = { key: "help", kind: "help", title: "Something practical on your mind?", text: "One volunteer can help with one thing, for free.", href: "/buddy", link: "Find a City Buddy", dismissible: true };

/** One thing that fits everything we were told, with the facts that decide it. Someone who goes alone is only offered that. */
function match(state: State, preferences: Preferences): Action[] {
  const { plans, outings, alone } = search(state, preferences);
  const plan = plans.find((each) => each.hostId !== "you" && seatsLeft(state, each.stages[0]) > 0 && !each.stages.some((stage) => state.stages[stage.id]));
  const planned = new Set(state.social.intentions.map(({ outingId }) => outingId));
  const outing = [...outings, ...alone].find((each) => !planned.has(each.id) && !state.visits[each.id] && nextOpenDay(each, state));
  return [plan, outing].flatMap((item): Action[] => {
    if (!item) return [];
    const when = "stages" in item ? `${formatShortDate(item.stages[0].date)}, ${formatRange(item.stages[0].start, item.stages[0].end)}` : `Any time that suits you, best ${formatRange(item.bestFrom, item.bestTo)}`;
    return [{ key: `match-${item.id}`, kind: "match", item, title: item.title, text: `${when}. ${factLine(state, item)}.`, href: `/plans/${item.id}`, link: "stages" in item ? "See this plan" : "See this place", dismissible: true }];
  });
}

function nothing(state: State): Action[] {
  // The budget and what someone eats still hold. The area and activity don’t, and the line says where it is.
  const alone = (interests: Interest[]) => search(state, { ...state.preferences, interests, company: "alone", locality: null }).outings.find((outing) => nextOpenDay(outing, state));
  const elsewhere = alone(state.preferences.interests) ?? alone([]);
  return [
    { key: "none", kind: "none", title: "Nothing here fits yet", text: "Tell hosts what you’d join. They see only how many people asked.", href: "/explore#ask-hosts", link: "Say what you’d join" },
    ...(elsewhere ? [{ key: `alone-${elsewhere.id}`, kind: "none" as const, item: elsewhere, title: elsewhere.title, text: `Something to do alone in the meantime. ${factLine(state, elsewhere)}.`, href: `/plans/${elsewhere.id}`, link: "See this place" }] : []),
    { ...HELP, kind: "none", title: "Or ask a local", dismissible: false },
  ];
}

const upcoming = (state: State): Action[] =>
  ahead(state).filter(({ status, outing, date }) => status !== "cancelled" && status !== "offered" && !(outing && dayStatus(outing, date).status === "closed")).slice(0, 1).map((item) => {
    const { id, title } = (item.plan ?? item.outing)!;
    return { key: `upcoming-${item.key}`, kind: "upcoming", ahead: item, item: (item.plan ?? item.outing)!, title, text: formatShortDate(item.date), href: `/plans/${id}`, link: "See the details" };
  });

/** The order is the whole rule: what can’t wait, what’s coming, what just happened, what’s been missed, what might fit. */
export function nextActions(state: State): Next {
  const away = new Set(state.dismissed ?? []);
  const isNew = attendedPlans(state).length === 0 && Object.keys(state.visits).length === 0;
  const queue = [...changes(state), ...upcoming(state), ...recent(state), ...returning(state), ...match(state, state.preferences)].filter(({ key }) => !away.has(key));
  if (!queue.length) queue.push(...nothing(state));
  const [lead] = queue;
  const seen = new Set([lead!.href]);
  // A member’s week has its own list of ideas, so they aren’t given twice
  const listed = state.member !== null && state.social.settings.suggestions;
  const more = [...queue.filter(({ kind }) => kind === "change" || kind === "upcoming"), ...related(state), ...(isNew ? [queue.find(({ kind }) => kind === "match") ?? [], HELP].flat() : []), ...queue]
    .filter((action) => action !== lead && !away.has(action.key) && !(listed && action.kind === "match"))
    // Adding a part to a plan is worth saying even when that plan leads
    .filter((action) => action.kind === "related" || (!seen.has(action.href) && Boolean(seen.add(action.href))));
  return { lead: lead!, more: [...new Set(more)].slice(0, 2) };
}

export const MOODS = { quiet: "Some quiet time", company: "Company", activity: "Something active", help: "A bit of help" } as const;
export type Mood = keyof typeof MOODS;

/** Answers how someone feels today, and forgets it. Limits they’ve set still hold, and so does wanting to be alone. */
export function forMood(state: State, mood: Mood, shown: ReadonlySet<string> = new Set()): Action {
  if (mood === "help") return HELP;
  const base = { ...lookingFor(state), wants: [] };
  const active: Interest[] = ["badminton", "walks"];
  const joinable = (plan: Plan) => seatsLeft(state, plan.stages[0]) > 0 && !state.stages[plan.stages[0].id];
  const options = (): (Plan | Outing)[] => {
    if (mood === "quiet") {
      const { outings } = search(state, { ...base, company: "alone" });
      return [...outings.filter((outing) => canGo(outing, state.today, state)), ...outings.filter((outing) => nextOpenDay(outing, state))];
    }
    if (mood === "company") return search(state, { ...base, company: base.company === "alone" ? "any" : base.company }).plans.filter(joinable);
    const found = search(state, { ...base, interests: active });
    return [...found.plans.filter(joinable), ...found.outings, ...found.alone];
  };
  // Something that isn’t on the page already, when there is one
  const found = options();
  const item = found.find(({ id }) => !shown.has(id)) ?? found[0];
  if (!item) return { key: `mood-${mood}`, kind: "none", title: "Nothing that fits your choices right now", text: "You could widen them, or tell hosts what you’d join.", href: "/explore", link: "Look on Explore" };
  const when = "stages" in item ? `${formatShortDate(item.stages[0].date)}, ${formatRange(item.stages[0].start, item.stages[0].end)}` : dayText(item, state.today).replace(/\.$/, "");
  return { key: `mood-${mood}`, kind: "match", item, title: item.title, text: `${when}. ${factLine(state, item)}.`, href: `/plans/${item.id}`, link: "stages" in item ? "See this plan" : "See this place" };
}
