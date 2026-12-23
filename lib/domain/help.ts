import { demandTotals, SLOTS } from "./demand";
import { amountOf, budgetLimit, explainFit, factLine, formatRupees, lookingFor, search } from "./fit";
import { budgetFor, spendLimit } from "./limits";
import { canGo, dayStatus, nextOpenDay } from "./opening";
import { ahead } from "./progress";
import { repeatHref } from "./repeat";
import { allPlans, attendedPlans, connections, findOuting, isPast, peopleAt, seatsLeft } from "./selectors";
import { addDays, formatDate, formatRange, formatShortDate, minutesBetween, nextWeekday, weekdayOf } from "./time";
import {
  AVAILABILITY, BUDGETS, COMPANY, INTERESTS, LOCALITIES,
  type Command, type DemandEntry, type Interest, type Locality, type Outing, type Plan, type Preferences, type State,
} from "./types";

// What the assistant can do beyond a conversation. For each kind of help, this file gathers the facts and the only
// options it may choose from, and has an answer of its own for when AI is off. The AI chooses and explains. It never
// adds an option, a date, a time or a price, and nothing happens until the member presses a button.

export const HELP_KINDS = ["fit", "day", "again", "people", "start", "change"] as const;
export type HelpKind = (typeof HELP_KINDS)[number];

export type Slot = { date: string; start: string; end: string };
export type Option = {
  id: string;
  href: string;
  title: string;
  /** What the AI and the member both see. Never holds another person’s name. */
  facts: string;
  /** False when the title is a person’s name, which stays on the device */
  shareTitle: boolean;
  link: string;
  slot?: Slot & { locality: Locality };
  act?: { label: string; command: Command; success: string };
  /** Where a message or a title written for this option goes */
  draftFor?: string;
  /** Used when there is no AI to write one */
  draft?: string;
};
export type Changes = Partial<Pick<Preferences, "locality" | "availability" | "budget" | "company">>;
export type Brief = {
  kind: HelpKind;
  /** Facts about the member’s own time here, one a line */
  about: string[];
  options: Option[];
  /** Why there is nothing to choose from */
  empty: string;
  reply: string;
};
export type Pick = { id: string; why: string; weigh: string; draft: string | null };
export type Help = { reply: string; picks: Pick[]; changes: Changes };

const MOST_OPTIONS = 40;
export const MOST_PICKS = 3;
const NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const times = (count: number) => (count === 1 ? "once" : count === 2 ? "twice" : `${count} times`);
const isPlan = (item: Plan | Outing): item is Plan => "stages" in item;
const costOf = (item: Plan | Outing) => (isPlan(item) ? item.stages[0].cost : item.cost);
const joinable = (state: State, plan: Plan) =>
  !plan.cancelled && plan.hostId !== "you" && !isPast(state, plan) && seatsLeft(state, plan.stages[0]) > 0 && !plan.stages.some(({ id }) => ["confirmed", "waitlisted", "offered"].includes(state.stages[id] ?? ""));

/** Someone’s choices in words. What they eat is left out, because it never goes to an AI. */
export const choicesText = ({ interests, locality, company, budget, availability }: Preferences) =>
  `Their choices: activity ${interests.map((interest) => INTERESTS[interest]).join(" or ") || "any"}, area ${locality ? LOCALITIES[locality] : "any"}, company ${COMPANY[company]}, budget ${BUDGETS[budget]}, free ${AVAILABILITY[availability]}.`;

// Level 2: why something suits someone

export function fitBrief(state: State, item: Plan | Outing): Brief {
  const looking = lookingFor(state);
  // What the food notes say would give away what someone eats
  const { suits, consider } = explainFit(state, { ...looking, food: { mode: null, cuisines: [], diets: [] } }, item);
  const before = attendedPlans(state).filter((plan) => plan.interest === item.interest && plan.id !== item.id).length;
  const alone = Object.entries(state.visits).reduce((sum, [id, dates]) => sum + (id !== item.id && findOuting(state, id)?.interest === item.interest ? dates.length : 0), 0);
  const here = state.visits[item.id]?.length ?? 0;
  const known = isPlan(item) ? peopleAt(state, item).filter(({ id }) => connections(state).some((person) => person.id === id)).length : 0;
  const kind = INTERESTS[item.interest].toLowerCase();
  const history = [
    before ? `They have been to ${kind} with other people ${times(before)}.` : "",
    alone ? `They have gone out alone for ${kind} ${times(alone)}.` : "",
    here ? `They have been to this exact place ${times(here)}.` : "",
    known ? `${known === 1 ? "One person" : `${known} people`} they’d like to meet again will be there.` : "",
  ].filter(Boolean);
  const when = isPlan(item)
    ? item.stages.map((stage, index) => `${index ? "Optional part" : "Main part"}: ${stage.title}, ${formatShortDate(stage.date)} ${formatRange(stage.start, stage.end)}.`).join(" ")
    : `Best ${formatRange(item.bestFrom, item.bestTo)}, about ${item.minutes} minutes.`;
  return {
    kind: "fit",
    about: [choicesText(looking), ...history, ...suits.map((text) => `Checked: ${text}`), ...consider.map((text) => `To weigh up: ${text}`)],
    options: [{
      id: item.id, href: `/plans/${item.id}`, title: item.title, shareTitle: true, link: "See the details",
      facts: [INTERESTS[item.interest], factLine(state, item), when, item.goodFor ? `Good for: ${item.goodFor}.` : "", item.summary].filter(Boolean).join(". ").replace(/\.\. /g, ". "),
    }],
    empty: "",
    reply: suits.length || consider.length ? [...suits.slice(0, 2), ...consider.slice(0, 1)].join(" ") : "Choose an area, company or budget on Explore, and I can say more about how it fits.",
  };
}

// Level 3: a day around what is already planned

export type Fixed = Slot & { title: string; href: string; locality: Locality; certain: boolean; anyTime: boolean };

const minutesOf = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
const timeOf = (minutes: number) => `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
const LAST_MINUTE = 23 * 60 + 59;
/** Assumption: half an hour to get somewhere in the same area, an hour to another one */
const travel = (a: Locality, b: Locality) => (a === b ? 30 : 60);
export const TRAVEL_NOTE = "We leave half an hour between things in the same area and an hour between areas. Bengaluru traffic can need more.";

/** Whether two things fit in one day, with time to get from one to the other */
export function clash(a: Slot & { locality: Locality }, b: Slot & { locality: Locality }): boolean {
  if (a.date !== b.date) return false;
  const gap = travel(a.locality, b.locality);
  return minutesOf(a.start) < minutesOf(b.end) + gap && minutesOf(b.start) < minutesOf(a.end) + gap;
}

const outingSlot = (outing: Outing, date: string, start = outing.bestFrom): Slot & { locality: Locality } =>
  ({ date, start, end: timeOf(Math.min(LAST_MINUTE, minutesOf(start) + outing.minutes)), locality: outing.locality });

/** What someone has already said yes to, is waiting for or means to do on a day */
export function fixedOn(state: State, date: string): Fixed[] {
  return ahead(state).flatMap(({ plan, outing, status, date: on }): Fixed[] => {
    if (status === "cancelled") return [];
    if (outing) return on === date ? [{ ...outingSlot(outing, date), title: outing.title, href: `/plans/${outing.id}`, certain: true, anyTime: true }] : [];
    return plan!.stages.filter((stage) => stage.date === date && ["confirmed", "offered", "waitlisted"].includes(state.stages[stage.id] ?? "")).map((stage) => ({
      date, start: stage.start, end: stage.end, locality: plan!.locality, href: `/plans/${plan!.id}`, anyTime: false,
      title: plan!.stages.length > 1 ? `${plan!.title}: ${stage.title}` : plan!.title, certain: state.stages[stage.id] === "confirmed",
    }));
  }).sort((a, b) => a.start.localeCompare(b.start));
}

/** The earliest good time for somewhere open, clear of everything else that day */
export function freeSlot(state: State, outing: Outing, date: string, busy: Array<Slot & { locality: Locality }>): (Slot & { locality: Locality }) | null {
  const day = dayStatus(outing, date);
  if (day.status === "closed") return null;
  const now = date === state.today ? minutesOf(state.time) : 0;
  const latest = Math.max(minutesOf(outing.bestFrom), minutesOf(outing.bestTo) - outing.minutes);
  for (let start = minutesOf(outing.bestFrom); start <= latest; start += 15) {
    const slot = outingSlot(outing, date, timeOf(start));
    const open = day.status === "unknown" || day.hours.some(([from, to]) => slot.start >= from && slot.end <= to);
    if (start > now && open && !busy.some((each) => clash(slot, each))) return slot;
  }
  return null;
}

export function dayBrief(state: State, date: string, words = ""): Brief {
  const fixed = fixedOn(state, date);
  const limit = spendLimit(words);
  const looking: Preferences = { ...lookingFor(state), availability: "any" };
  const { plans, outings, alone, elsewhere } = search({ ...state, daysAhead: Math.max(state.daysAhead, 8) }, looking);
  const items: Array<Plan | Outing> = [...plans, ...outings, ...alone, ...elsewhere.plans, ...elsewhere.outings, ...elsewhere.alone];
  const options = items.filter((item) => limit === null || amountOf(costOf(item)) <= limit).flatMap((item): Option[] => {
    if (isPlan(item)) {
      const [first] = item.stages;
      const slot = { date, start: first.start, end: first.end, locality: item.locality };
      if (first.date !== date || !joinable(state, item) || fixed.some((each) => clash(slot, each))) return [];
      return [{ id: item.id, href: `/plans/${item.id}`, title: item.title, shareTitle: true, link: "See it and join", slot, facts: `With other people. ${INTERESTS[item.interest]} · ${factLine(state, item)}. ${item.summary}` }];
    }
    if (fixed.some(({ href }) => href === `/plans/${item.id}`)) return [];
    const slot = freeSlot(state, item, date, fixed);
    return slot ? [{
      id: item.id, href: `/plans/${item.id}`, title: item.title, shareTitle: true, link: "See the details", slot,
      facts: `On their own. ${INTERESTS[item.interest]} · ${factLine(state, item)}. About ${item.minutes} minutes. ${item.summary}`,
      act: { label: "Add to my week", command: { type: "plan-outing", outingId: item.id, date }, success: `It’s on your week for ${formatShortDate(date)}.` },
    }] : [];
  }).slice(0, MOST_OPTIONS);
  return {
    kind: "day",
    about: [
      `The day: ${formatDate(date)}.`, choicesText(looking),
      ...(fixed.length ? fixed.map((each) => `Already planned: ${each.title}, ${formatRange(each.start, each.end)}, ${LOCALITIES[each.locality]}${each.certain ? "" : ", not confirmed yet"}.`) : ["Nothing is planned that day yet."]),
    ],
    options,
    empty: "Nothing on familr fits around that day. A free day is fine too, or you could try another one.",
    reply: fixed.length ? "These fit around what you already have." : "The day is open. These could fit into it.",
  };
}

/** Puts chosen things into the day one by one. A place moves to a free time. A plan that clashes is left out. */
export function arrange(state: State, date: string, brief: Brief, ids: string[]): Array<Option & { slot: NonNullable<Option["slot"]> }> {
  const busy: Array<Slot & { locality: Locality }> = [...fixedOn(state, date)];
  return ids.flatMap((id) => {
    const option = brief.options.find((each) => each.id === id);
    if (!option?.slot) return [];
    const outing = option.act ? findOuting(state, id) : undefined;
    const slot = outing ? freeSlot(state, outing, date, busy) : busy.some((each) => clash(option.slot!, each)) ? null : option.slot;
    if (!slot) return [];
    busy.push(slot);
    return [{ ...option, slot }];
  }).sort((a, b) => a.slot.start.localeCompare(b.slot.start));
}

// Level 4: what is worth repeating

/** The weekday someone usually goes, once there are two to compare */
function usualDay(dates: string[]): number | null {
  const counts = new Map<number, number>();
  for (const date of dates) counts.set(weekdayOf(date), (counts.get(weekdayOf(date)) ?? 0) + 1);
  const [day, count] = [...counts].sort((a, b) => b[1] - a[1])[0] ?? [];
  return day !== undefined && count! >= 2 ? day : null;
}
const usual = (dates: string[]) => { const day = usualDay(dates); return day === null ? "" : ` Usually on a ${NAMES[day]}.`; };

export function againBrief(state: State): Brief {
  const coming = new Set(ahead(state).filter(({ status }) => status !== "cancelled").map(({ plan, outing }) => (plan ?? outing)!.title));
  const plans = new Map<string, Plan[]>();
  for (const plan of attendedPlans(state)) plans.set(`${plan.title}/${plan.hostId}`, [...(plans.get(`${plan.title}/${plan.hostId}`) ?? []), plan]);
  const found = [
    ...[...plans.values()].map((went) => {
      const last = went[0]!;
      const dates = went.map(({ stages }) => stages[0].date);
      const again = went.some(({ id }) => state.reconnections[id]?.mutualIds.length);
      const thanked = went.some(({ id }) => state.social.thanked.some((key) => key.startsWith(`${id}/`)));
      const href = repeatHref(state, last);
      const next = href.startsWith("/plans/") ? allPlans(state).find(({ id }) => href === `/plans/${id}`) : undefined;
      return {
        title: last.title, dates, signs: (again ? 2 : 0) + (thanked ? 1 : 0),
        option: {
          id: last.id, href, title: last.title, shareTitle: true, link: next ? "See the next one" : "Plan it again",
          facts: `With other people. ${INTERESTS[last.interest]}, ${LOCALITIES[last.locality]}. Went ${times(dates.length)}, last on ${formatShortDate(dates[0]!)}.${usual(dates)}${again ? " There’s someone from it they’d meet again." : ""}${thanked ? " They thanked someone afterwards." : ""} ${next ? `The next one is on ${formatShortDate(next.stages[0].date)}${seatsLeft(state, next.stages[0]) ? "" : ", and it’s full with a waitlist"}.` : "Nobody has planned the next one yet."}`,
        } satisfies Option,
      };
    }),
    ...Object.entries(state.visits).flatMap(([id, visited]) => {
      const outing = findOuting(state, id);
      if (!outing || !visited.length) return [];
      const dates = [...visited].sort().reverse();
      const day = usualDay(dates) ?? weekdayOf(dates[0]!);
      const wanted = nextWeekday(state.today, day);
      const date = canGo(outing, wanted, state) ? wanted : nextOpenDay(outing, state, addDays(state.today, 1));
      return [{
        title: outing.title, dates, signs: state.saved.includes(id) ? 1 : 0,
        option: {
          id, href: `/plans/${id}`, title: outing.title, shareTitle: true, link: "Pick another day",
          facts: `On their own. ${INTERESTS[outing.interest]}, ${LOCALITIES[outing.locality]}. Been ${times(dates.length)}, last on ${formatShortDate(dates[0]!)}.${usual(dates)}${state.saved.includes(id) ? " They saved it." : ""}${date ? ` ${formatShortDate(date)} could work.` : ""}`,
          ...(date ? { act: { label: `Add it for ${formatShortDate(date)}`, command: { type: "plan-outing", outingId: id, date } as const, success: `It’s on your week for ${formatShortDate(date)}.` } } : {}),
        } satisfies Option,
      }];
    }),
  ].filter(({ title }) => !coming.has(title)).sort((a, b) => b.dates.length + b.signs - a.dates.length - a.signs || b.dates[0]!.localeCompare(a.dates[0]!));
  return {
    kind: "again",
    about: [choicesText(state.preferences), `Today is ${formatDate(state.today)}.`],
    options: found.map(({ option }) => option).slice(0, MOST_OPTIONS),
    empty: "There’s nothing to repeat yet. Once you’ve been somewhere, I can help you make it a habit.",
    reply: "You’ve been to these before, and going back is how a place becomes yours.",
  };
}

// Level 5: people someone would like to see again

const TALKED_DAYS = 14;

/** Only people who both said they’d meet again. Names stay on the device: the AI sees “person-1”. */
export function peopleBrief(state: State): Brief {
  const met = attendedPlans(state);
  const upcoming = ahead(state).flatMap(({ plan, status }) => (plan && status !== "cancelled" ? [plan] : []));
  const options = connections(state).flatMap((person): Array<Omit<Option, "id"> & { last: string }> => {
    const shared = met.filter((plan) => plan.hostId === person.id || plan.attendeeIds.includes(person.id));
    const last = shared[0];
    // Already seeing them, or already talking
    if (!last || upcoming.some((plan) => plan.hostId === person.id || plan.attendeeIds.includes(person.id))) return [];
    if (state.social.messages[`direct-${person.id}`]?.some(({ at }) => at.slice(0, 10) > addDays(state.today, -TALKED_DAYS))) return [];
    const interests = new Set(shared.map(({ interest }) => interest));
    const { plans, outings } = search(state, { ...state.preferences, interests: [...interests], company: "any" });
    const idea = plans.find((plan) => joinable(state, plan)) ?? outings.find((outing) => nextOpenDay(outing, state));
    const when = idea ? (isPlan(idea) ? `on ${formatShortDate(idea.stages[0].date)}` : "any day that suits you both") : "";
    const weeks = Math.floor((Date.parse(state.today) - Date.parse(last.stages[0].date)) / 604_800_000);
    return [{
      href: `/talk/direct-${person.id}`, title: person.name, shareTitle: false, link: "Open the message", draftFor: `direct-${person.id}`, last: last.stages[0].date,
      facts: `You’ve been to ${shared.length === 1 ? "one thing" : `${shared.length} things`} together. The last was ${last.title}, ${formatShortDate(last.stages[0].date)}${weeks >= 2 ? `, ${weeks} weeks ago` : ""}. You both said you’d meet again.${idea ? ` Something to suggest: ${idea.title}, ${LOCALITIES[idea.locality]}, ${when}.` : ""}`,
      draft: idea ? `Would you like to go to “${idea.title}” with me${isPlan(idea) ? `, ${when}` : " some day soon"}?` : `Shall we do something like “${last.title}” again?`,
    }];
  }).sort((a, b) => a.last.localeCompare(b.last)).map(({ last: _last, ...option }, index): Option => ({ id: `person-${index + 1}`, ...option })).slice(0, MOST_OPTIONS);
  return {
    kind: "people",
    about: [`Today is ${formatDate(state.today)}.`],
    options,
    empty: connections(state).length ? "You’re already in touch with everyone you’ve said you’d meet again, or you have something planned together." : "This works once you and someone else have both said you’d meet again after a plan.",
    reply: "It’s been a while, and you both said you’d meet again. No need to message everyone.",
  };
}

// Level 6: what people want and nobody has started

const slotOf = ({ date, start }: { date: string; start: string }): DemandEntry["slot"] | null => {
  const day = weekdayOf(date);
  if (day === 6) return start < "13:00" ? "saturday-morning" : null;
  if (day === 0) return start < "13:00" ? "sunday-morning" : null;
  return start >= "17:00" ? "weekday-evening" : null;
};
const slotText = (slot: DemandEntry["slot"]) => SLOTS[slot].replace("Weekday", "weekday");

/** Totals only. A group under three is never counted out loud. */
export function startBrief(state: State): Brief {
  const been = attendedPlans(state);
  const options = demandTotals(state).map(({ interest, locality, slot, label }) => {
    const supply = allPlans(state).filter((plan) => !plan.cancelled && !isPast(state, plan) && plan.interest === interest && plan.locality === locality && slotOf(plan.stages[0]) === slot);
    const open = supply.filter((plan) => seatsLeft(state, plan.stages[0]) > 0).length;
    const done = been.filter((plan) => plan.interest === interest).length + Object.entries(state.visits).filter(([id]) => findOuting(state, id)?.interest === interest).length;
    const count = Number(/^\d+/.exec(label)?.[0] ?? 0);
    const near = state.preferences.locality === locality;
    return {
      rank: (open ? 0 : 100) + count * 4 + (done ? 6 : 0) + (near ? 4 : 0),
      option: {
        id: `${interest}-${locality}-${slot}`, title: `${INTERESTS[interest]} in ${LOCALITIES[locality]}, ${slotText(slot)}`, shareTitle: true, link: "Start this plan",
        href: `/create?${new URLSearchParams({ interest, area: locality, slot })}`, draftFor: "create",
        facts: `${label} asked for it. ${open ? `${open === 1 ? "One plan" : `${open} plans`} at that time still ${open === 1 ? "has" : "have"} places.` : supply.length ? "Every plan at that time is full." : "Nobody has planned one."}${done ? ` You’ve done ${INTERESTS[interest].toLowerCase()} here before.` : ""}${near ? " It’s in the area you chose." : ""}`,
      } satisfies Option,
    };
  }).sort((a, b) => b.rank - a.rank).map(({ option }) => option);
  return {
    kind: "start",
    about: [`They have hosted ${been.filter(({ hostId }) => hostId === "you").length} plans and joined ${been.filter(({ hostId }) => hostId !== "you").length}.`],
    options,
    empty: "Nobody has asked for anything yet. You can still start whatever you’d enjoy yourself.",
    reply: "Here’s what people asked for, starting with what nobody has planned. Asking isn’t a promise to come.",
  };
}

// Level 7: when life changes

const LEAVING = /\b(?:from|leaving|left)\s+$/i;
function areaIn(text: string): Locality | undefined {
  const found = (Object.keys(LOCALITIES) as Locality[]).flatMap((key) => {
    const at = text.toLowerCase().lastIndexOf(LOCALITIES[key].split(" ")[0]!.toLowerCase());
    return at >= 0 && !LEAVING.test(text.slice(0, at)) ? [{ key, at }] : [];
  });
  return found.sort((a, b) => b.at - a.at)[0]?.key;
}

/** What someone’s own words say has changed. The AI’s reading goes first when there is one. */
export function changesIn(text: string): Changes {
  const limit = spendLimit(text);
  const locality = areaIn(text);
  const evenings = /(evening|night|late) shifts?|work(ing)? (the )?(evenings?|nights?|late)|evenings? (are|is) (gone|taken|busy)|(only|just) (free )?(on |at )?(the )?weekends?|busy (on )?weekdays?/i.test(text);
  const weekends = /work(ing)? (on )?(the )?(weekends?|saturdays?)|weekends? (are|is) (gone|taken|busy)|(only|just) (free )?(in |on )?(the )?(weekday )?evenings?/i.test(text);
  const alone = /\b(by myself|on my own|alone|time to myself|less company)\b/i.test(text);
  const company = /\b(more people|more company|lonely|meet (more )?people|small group)\b/i.test(text);
  return {
    ...(locality ? { locality } : {}),
    ...(weekends ? { availability: "evenings" as const } : evenings ? { availability: "weekends" as const } : {}),
    ...(limit !== null ? { budget: budgetFor(limit) } : /less money|money is tight|tight (on )?(money|budget)|sav(e|ing) (up|money)|spend less|cut(ting)? (back|down)/i.test(text) ? { budget: "200" as const } : {}),
    ...(alone ? { company: "alone" as const } : company ? { company: "small" as const } : {}),
  };
}

/** Only what really differs from what someone chose before */
export function realChanges(state: State, changes: Changes): Changes {
  return Object.fromEntries(Object.entries(changes).filter(([key, value]) => value !== undefined && value !== state.preferences[key as keyof Changes])) as Changes;
}
export const changeText = (changes: Changes): string[] => [
  ...(changes.locality !== undefined ? [`Area: ${changes.locality ? LOCALITIES[changes.locality] : "any"}`] : []),
  ...(changes.availability ? [`Free: ${AVAILABILITY[changes.availability].toLowerCase()}`] : []),
  ...(changes.budget ? [`Budget: ${BUDGETS[changes.budget].toLowerCase()}`] : []),
  ...(changes.company ? [`Company: ${COMPANY[changes.company].toLowerCase()}`] : []),
];

export type Habit = { id: string; title: string; href: string; detail: string; keeps: boolean; reason: string };

/** What someone does now, and whether it still suits the new choices. Nothing is cancelled for them. */
export function habits(state: State, changes: Changes = {}): Habit[] {
  const next = { ...state.preferences, ...changes };
  const judge = (item: Plan | Outing) => {
    const reasons = [
      next.locality && changes.locality !== undefined && item.locality !== next.locality ? `It’s in ${LOCALITIES[item.locality]}.` : "",
      amountOf(costOf(item)) > budgetLimit(next) ? `It costs ${formatRupees(amountOf(costOf(item)))}.` : "",
      isPlan(item) && next.company === "alone" ? "It’s with other people." : "",
      isPlan(item) && changes.availability && !fitsTime(item, next) ? `It’s on ${formatShortDate(item.stages[0].date)} at a time you may not have.` : "",
    ].filter(Boolean);
    return { keeps: reasons.length === 0, reason: reasons.join(" ") };
  };
  const coming = ahead(state).filter(({ status }) => status !== "cancelled").map(({ plan, outing, date }) => ({ item: (plan ?? outing)!, detail: `Coming up on ${formatShortDate(date)}` }));
  const regular = Object.entries(state.visits).flatMap(([id, dates]) => { const outing = findOuting(state, id); return outing && dates.length > 1 ? [{ item: outing, detail: `You’ve been ${times(dates.length)}` }] : []; });
  const seen = new Set<string>();
  return [...coming, ...regular].filter(({ item }) => !seen.has(item.id) && Boolean(seen.add(item.id))).slice(0, 8)
    .map(({ item, detail }) => ({ id: item.id, title: item.title, href: `/plans/${item.id}`, detail, ...judge(item) }));
}

const fitsTime = (plan: Plan, { availability }: Preferences) => {
  const { date, start } = plan.stages[0];
  const weekend = [0, 6].includes(weekdayOf(date));
  return availability === "any" || (availability === "weekends" ? weekend : !weekend && start >= "17:00");
};

/** With no changes known yet it offers everything, so the AI can read the change and choose at once. `fitting` then checks. */
export function changeBrief(state: State, changes: Changes = {}): Brief {
  const now = habits(state, changes);
  const known = new Set(now.map(({ id }) => id));
  const settled = Object.keys(changes).length > 0;
  const { plans, outings, alone } = search(state, settled ? { ...state.preferences, ...changes } : { ...state.preferences, locality: null, availability: "any", budget: "any", company: "any" });
  const options = [...plans.filter((plan) => joinable(state, plan)), ...outings, ...alone].filter(({ id }) => !known.has(id)).map((item): Option => ({
    id: item.id, href: `/plans/${item.id}`, title: item.title, shareTitle: true, link: "See the details",
    facts: `${isPlan(item) ? `With other people, ${formatShortDate(item.stages[0].date)} ${formatRange(item.stages[0].start, item.stages[0].end)}` : `On their own, best ${formatRange(item.bestFrom, item.bestTo)}`}. ${INTERESTS[item.interest]} · ${factLine(state, item)}.`,
  }));
  return {
    kind: "change",
    about: [choicesText(state.preferences), ...(now.length ? now.map(({ title, detail }) => `In their routine: ${title}. ${detail}.`) : ["They have no routine here yet."])],
    options: options.slice(0, MOST_OPTIONS),
    empty: "Nothing on familr fits the new shape of your week yet.",
    reply: settled ? "Change is a good time to keep what still works and swap one thing." : "Tell me what’s different, such as your area, your free time or your budget.",
  };
}

/** Drops anything that breaks the new limits, whoever suggested it */
export function fitting(state: State, changes: Changes, ids: string[]): string[] {
  const { plans, outings, alone } = search(state, { ...state.preferences, ...changes });
  const allowed = new Set([...plans, ...outings, ...alone].map(({ id }) => id));
  return ids.filter((id) => allowed.has(id));
}

// Shared

/** The answer without AI: the first few options, which are already in a sensible order */
export function ownHelp(brief: Brief, changes: Changes = {}): Help {
  return {
    reply: brief.options.length ? brief.reply : brief.empty,
    picks: brief.kind === "fit" ? [] : varied(brief).slice(0, MOST_PICKS).map(({ id }) => ({ id, why: "", weigh: "", draft: null })),
    changes,
  };
}
/** A day of three walks isn’t much of a day, so one of each kind goes first */
function varied({ kind, options }: Brief): Option[] {
  if (kind !== "day") return options;
  const seen = new Set<string>();
  const first = options.filter(({ facts }) => { const activity = (Object.keys(INTERESTS) as Interest[]).find((key) => facts.includes(INTERESTS[key]))!; return !seen.has(activity) && Boolean(seen.add(activity)); });
  return [...first, ...options.filter((option) => !first.includes(option))];
}

const DAY_WORDS: Record<string, number> = { sunday: 0, monday: 1, tuesday: 2, wednesday: 3, thursday: 4, friday: 5, saturday: 6 };
/** The day someone names, within a week from today */
export function dayIn(text: string, today: string): string | null {
  if (/\btomorrow\b/i.test(text)) return addDays(today, 1);
  if (/\b(today|tonight)\b/i.test(text)) return today;
  const name = /\b(sunday|monday|tuesday|wednesday|thursday|friday|saturday|weekend)\b/i.exec(text)?.[1]?.toLowerCase();
  if (!name) return null;
  const day = name === "weekend" ? 6 : DAY_WORDS[name]!;
  return weekdayOf(today) === day ? today : nextWeekday(today, day);
}

/** Which kind of help plain words ask for. Null is the ordinary conversation. */
export function helpFor(text: string): Exclude<HelpKind, "fit"> | null {
  if (/\b(plan|organi[sz]e|fill|arrange|sort out|map out)\b.{0,20}\b(my|the|a|this|next)\b.{0,20}\b((sun|mon|tues|wednes|thurs|fri|satur)day|weekend|day|tomorrow)\b/i.test(text)) return "day";
  if (/\b(reconnect|catch up with|get back in touch|(see|meet|message) (him|her|them|someone|people|anyone|somebody) again|haven.?t (seen|spoken))\b/i.test(text)) return "people";
  if (/\b(what (do|are) people (want|asking)|what (should|could|can) i (host|start|organi[sz]e)|i (want|would like|.d like) to host|new activit(y|ies) (to|i could) (start|host))\b/i.test(text)) return "start";
  if (/\b(my (new )?(routine|shifts?|hours|schedule) (has|have|is|are|changed|needs?|doesn)|adapt my|things have changed|now i work|new (shifts?|hours|schedule))\b/i.test(text)) return "change";
  if (/\b((what|something|anything) .{0,30}(do|try|go to) again|repeat (something|what)|make (it|this|something) a (habit|routine)|things i (enjoyed|liked))\b/i.test(text)) return "again";
  return null;
}
