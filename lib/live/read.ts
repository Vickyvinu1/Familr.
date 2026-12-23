import type { SupabaseClient } from "@supabase/supabase-js";
import type { PlanDetails, VenueStatus } from "@/lib/domain/details";
import type { FoodTags } from "@/lib/domain/food";
import type { Opening } from "@/lib/domain/opening";
import type { MyPlace } from "@/lib/domain/places";
import type { Tip } from "@/lib/domain/tips";
import type { Social } from "@/lib/domain/social-types";
import {
  INTERESTS, LOCALITIES,
  type Cost, type DemandEntry, type Interest, type Locality, type Outing, type OutingScene, type Person,
  type Plan, type Preferences, type Stage, type StageStatus, type State,
} from "@/lib/domain/types";

/** Bengaluru is always 5 hours 30 minutes ahead of UTC. */
const OFFSET_MS = 5.5 * 3_600_000;
const MAX_PLANS = 500;

export function toLocal(instant: string | number): { date: string; time: string } {
  const text = new Date(new Date(instant).getTime() + OFFSET_MS).toISOString();
  return { date: text.slice(0, 10), time: text.slice(11, 16) };
}
export const toInstant = (date: string, time: string) => `${date}T${time}:00+05:30`;

type CostRow = { cost_kind: Cost["kind"]; amount_rupees: number };
type StageRow = CostRow & {
  id: number; position: number; title: string; starts_at: string; ends_at: string; venue: string; capacity: number; places_left: number; venue_status?: VenueStatus | null;
};
type PlanRow = {
  id: number; host_id: string; title: string; summary: string; interest: Interest; locality: Locality;
  format: Plan["format"]; cancelled_at: string | null; details?: PlanDetails | null; circle_id: number | null; free_places_left: number; stages: StageRow[];
};
type PlaceRow = {
  stage_id: number; status: "waitlisted" | "offered" | "confirmed" | "cancelled"; offer_expires_at: string | null; stages: { plan_id: number } | null;
};
type OutingRow = CostRow & {
  id: string; title: string; summary: string; interest: Interest; locality: Locality; scene: OutingScene | null;
  best_from: string; best_to: string; minutes: number; good_for: string; tip: string;
  address: string; hours: string; closed_on: number | null; source_name: string; source_url: string; checked_on: string | null;
  opening?: Opening | null; food?: FoodTags | null;
};
type ReconnectionRow = {
  plan_id: number; skipped: boolean; person_id: string | null; first_name: string | null;
};

export type Rows = {
  account: { id: string; email: string } | null;
  plans: PlanRow[];
  outings: OutingRow[];
  profile: { first_name: string } | null;
  places: PlaceRow[];
  saved: Array<{ item_id: string }>;
  visits: Array<{ outing_id: string; visited_on: string }>;
  demand: DemandEntry[];
  totals: Array<DemandEntry & { people: number | null }>;
  hosts: Array<{ id: string; first_name: string }>;
  people: Array<{ plan_id: number; member_id: string; first_name: string; about: string }>;
  reconnections: ReconnectionRow[];
  /** Already in the shape the screens use. Guests get communities and posts only. */
  social: Partial<Social>;
  myPlaces: MyPlace[];
  tips: Tip[];
  tastes: string[];
};

/** Before anything has loaded, and for whatever a guest can’t see. */
export const emptySocial = (): Social => ({
  communities: [], posts: [], proposals: [], circles: [], circlesDeclined: [], messages: {}, unread: {}, blocked: [], buddy: null, requests: [],
  openRequests: [], awards: [], benefits: [], redemptions: [], pool: 0, poolOpen: false, intentions: [],
  settings: { about: "", suggestions: true, motivation: "experiences", challenge: null, challengeOn: null },
  creator: null, paidOpen: false, notes: [], thanked: [], feedbackGiven: [], absences: [], markedAbsent: [], freeStages: [], standings: [], staff: false, desk: [],
});

const NONE: Omit<Rows, "plans" | "outings"> = {
  account: null, profile: null, places: [], saved: [], visits: [], demand: [], totals: [], hosts: [], people: [], reconnections: [], social: {}, myPlaces: [], tips: [], tastes: [],
};

/** Everything the screens need, in as few round trips as the rules allow. */
export async function readRows(client: SupabaseClient): Promise<Rows> {
  const { data: { session } } = await client.auth.getSession();
  const account = session ? { id: session.user.id, email: session.user.email ?? "" } : null;

  async function rows<T>(query: PromiseLike<{ data: unknown; error: { message: string } | null }>): Promise<T> {
    const { data, error } = await query;
    if (error) throw new Error(error.message);
    return data as T;
  }
  const readPlans = (ids: number[]) => {
    const open = `ends_at.gte.${new Date().toISOString()}`;
    return rows<PlanRow[]>(
      client.from("plans").select("*,free_places_left,stages(*,places_left)").or(ids.length ? `${open},id.in.(${ids.join(",")})` : open).order("id").limit(MAX_PLANS),
    );
  };
  const outings = rows<OutingRow[]>(client.from("outings").select("*").order("position"));
  const readSocial = () => rows<Partial<Social>>(client.rpc("social"));
  if (!account) {
    const [plans, places, social] = await Promise.all([readPlans([]), outings, readSocial()]);
    return { ...NONE, plans, outings: places, social };
  }

  await rows(client.rpc("pass_on_expired_offers"));
  const [profile, places, saved, visits, demand, totals, people, reconnections, social, myPlaces, tips, tastes] = await Promise.all([
    rows<Rows["profile"]>(client.from("profiles").select("first_name").eq("id", account.id).maybeSingle()),
    rows<PlaceRow[]>(client.from("places").select("stage_id,status,offer_expires_at,stages(plan_id)").neq("status", "cancelled")),
    rows<Rows["saved"]>(client.from("saved_items").select("item_id").order("saved_at")),
    rows<Rows["visits"]>(client.from("visits").select("outing_id,visited_on").order("visited_on")),
    rows<DemandEntry[]>(client.from("demand").select("interest,locality,slot")),
    rows<Rows["totals"]>(client.rpc("demand_totals")),
    rows<Rows["people"]>(client.rpc("my_plan_people")),
    rows<ReconnectionRow[]>(client.rpc("my_reconnections")),
    readSocial(),
    rows<MyPlace[]>(client.rpc("my_places")),
    rows<Tip[]>(client.rpc("my_tips")),
    rows<string[]>(client.rpc("my_tastes")),
  ]);
  const plans = await readPlans([...new Set(places.flatMap((place) => place.stages?.plan_id ?? []))]);
  const hostIds = [...new Set(plans.map((plan) => plan.host_id))];
  const hosts = hostIds.length ? await rows<Rows["hosts"]>(client.from("profiles").select("id,first_name").in("id", hostIds)) : [];
  return { account, plans, outings: await outings, profile, places, saved, visits, demand, totals, hosts, people, reconnections, social, myPlaces, tips, tastes };
}

const toCost = ({ cost_kind: kind, amount_rupees: amount }: CostRow): Cost => (kind === "free" ? { kind } : { kind, amount });

/** Turns what the database returned into the state every screen already understands. */
export function toState(rows: Rows, preferences: Preferences, now: number): State {
  const me = rows.account?.id;
  const today = toLocal(now);
  const stages: Record<string, StageStatus> = {};
  const offerEnds: Record<string, string> = {};
  const mine = new Map(rows.places.map((place) => [place.stage_id, place]));

  const toStage = (row: StageRow): Stage => {
    const [start, end] = [toLocal(row.starts_at), toLocal(row.ends_at)];
    const place = mine.get(row.id);
    const holds = place?.status === "confirmed" || place?.status === "offered";
    return {
      id: String(row.id), title: row.title, date: start.date, start: start.time, end: end.time, venue: row.venue,
      cost: toCost(row), capacity: row.capacity, taken: row.capacity - row.places_left - (holds ? 1 : 0),
      ...(row.venue_status ? { venueStatus: row.venue_status } : {}),
    };
  };

  const plans = rows.plans.flatMap((row): Plan[] => {
    const [first, ...rest] = [...row.stages].sort((a, b) => a.position - b.position);
    const hosting = row.host_id === me;
    const cancelled = row.cancelled_at !== null;
    if (!first || (cancelled && (hosting || row.stages.every((stage) => new Date(stage.ends_at).getTime() <= now)))) return [];
    for (const stage of row.stages) {
      const place = mine.get(stage.id);
      if (!place || place.status === "cancelled") continue;
      const over = new Date(stage.ends_at).getTime() <= now;
      if (!over) stages[stage.id] = place.status;
      else if (place.status === "confirmed" && !cancelled) stages[stage.id] = "attended";
      if (place.status === "offered" && place.offer_expires_at) offerEnds[stage.id] = place.offer_expires_at;
    }
    return [{
      id: String(row.id), title: row.title,
      summary: hosting ? "You’re hosting this one." : row.summary || `${INTERESTS[row.interest]} in ${LOCALITIES[row.locality]}, open to anyone on familr.`,
      interest: row.interest, locality: row.locality, format: row.format, hostId: hosting ? "you" : row.host_id,
      goodFor: "",
      bring: row.details?.bring ?? "",
      ...(row.details ? { details: row.details } : {}),
      cancellation: "Cancel any time before it starts so someone else can have the place.",
      attendeeIds: rows.people.flatMap((person) => (person.plan_id === row.id ? person.member_id : [])),
      stages: [toStage(first), ...rest.map(toStage)],
      ...(cancelled ? { cancelled } : {}),
      ...(row.circle_id === null ? {} : { circleId: String(row.circle_id) }),
      ...(row.format === "paid" ? { freePlaces: row.free_places_left } : {}),
    }];
  });

  const people: Record<string, Person> = {};
  const add = (id: string, name: string, note = "") => { people[id] ??= { id, name, note }; };
  rows.hosts.forEach((host) => { if (host.id !== me) add(host.id, host.first_name); });
  rows.people.forEach((person) => add(person.member_id, person.first_name, person.about));

  const reconnections: State["reconnections"] = {};
  for (const row of rows.reconnections) {
    const entry = (reconnections[row.plan_id] ??= { mutualIds: [], skipped: row.skipped });
    if (row.person_id && row.first_name) {
      entry.mutualIds.push(row.person_id);
      add(row.person_id, row.first_name);
    }
  }
  const social = { ...emptySocial(), ...rows.social };
  // People met through communities, circles and buddies can be reported or blocked too
  for (const circle of social.circles) circle.members.forEach((member) => add(member.id, member.name));
  for (const { authorId, author } of social.posts.flatMap((post) => [post, ...post.replies])) if (authorId && authorId !== "you") add(authorId, author);
  for (const request of social.requests) if (request.person) add(request.person.id, request.person.name, request.person.about);

  const visits: State["visits"] = {};
  for (const visit of rows.visits) (visits[visit.outing_id] ??= []).push(visit.visited_on);

  return {
    version: 1,
    today: today.date,
    time: today.time,
    account: rows.account ? { email: rows.account.email } : null,
    member: rows.profile ? { name: rows.profile.first_name } : null,
    preferences,
    plans: plans.filter((plan) => plan.hostId !== "you"),
    published: plans.filter((plan) => plan.hostId === "you"),
    outings: rows.outings.map((row): Outing => ({
      id: row.id, title: row.title, summary: row.summary, interest: row.interest, locality: row.locality,
      ...(row.scene ? { scene: row.scene } : {}),
      bestFrom: row.best_from.slice(0, 5), bestTo: row.best_to.slice(0, 5), minutes: row.minutes,
      cost: toCost(row), goodFor: row.good_for, tip: row.tip,
      ...(row.opening ? { opening: row.opening } : {}), ...(row.food ? { food: row.food } : {}),
      ...(row.checked_on ? { place: { address: row.address, hours: row.hours, closedOn: row.closed_on, source: { name: row.source_name, url: row.source_url }, checkedOn: row.checked_on } } : {}),
    })),
    people,
    // These totals already include the member’s own requests
    requests: rows.totals.map(({ people: count, ...entry }) => ({ ...entry, count })),
    daysAhead: 28,
    saved: rows.saved.map((row) => row.item_id),
    stages,
    offerEnds,
    released: {},
    demand: rows.demand,
    reconnections,
    social,
    visits,
    myPlaces: rows.myPlaces,
    tips: rows.tips,
    tastes: rows.tastes,
  };
}
