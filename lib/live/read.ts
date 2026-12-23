import type { SupabaseClient } from "@supabase/supabase-js";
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
  id: number; position: number; title: string; starts_at: string; ends_at: string; venue: string; capacity: number; places_left: number;
};
type PlanRow = {
  id: number; host_id: string; title: string; summary: string; interest: Interest; locality: Locality;
  format: Plan["format"]; cancelled_at: string | null; stages: StageRow[];
};
type PlaceRow = {
  stage_id: number; status: "waitlisted" | "offered" | "confirmed" | "cancelled"; offer_expires_at: string | null; stages: { plan_id: number } | null;
};
type OutingRow = CostRow & {
  id: string; title: string; summary: string; interest: Interest; locality: Locality; scene: OutingScene | null;
  best_from: string; best_to: string; minutes: number; good_for: string; tip: string;
};
type ReconnectionRow = {
  plan_id: number; skipped: boolean; joined_circle: boolean | null; person_id: string | null; first_name: string | null; person_joined_circle: boolean;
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
  people: Array<{ plan_id: number; member_id: string; first_name: string }>;
  reconnections: ReconnectionRow[];
};

const NONE: Omit<Rows, "plans" | "outings"> = {
  account: null, profile: null, places: [], saved: [], visits: [], demand: [], totals: [], hosts: [], people: [], reconnections: [],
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
      client.from("plans").select("*,stages(*,places_left)").or(ids.length ? `${open},id.in.(${ids.join(",")})` : open).order("id").limit(MAX_PLANS),
    );
  };
  const outings = rows<OutingRow[]>(client.from("outings").select("*").order("position"));
  if (!account) {
    const [plans, places] = await Promise.all([readPlans([]), outings]);
    return { ...NONE, plans, outings: places };
  }

  await rows(client.rpc("pass_on_expired_offers"));
  const [profile, places, saved, visits, demand, totals, people, reconnections] = await Promise.all([
    rows<Rows["profile"]>(client.from("profiles").select("first_name").eq("id", account.id).maybeSingle()),
    rows<PlaceRow[]>(client.from("places").select("stage_id,status,offer_expires_at,stages(plan_id)").neq("status", "cancelled")),
    rows<Rows["saved"]>(client.from("saved_items").select("item_id").order("saved_at")),
    rows<Rows["visits"]>(client.from("visits").select("outing_id,visited_on").order("visited_on")),
    rows<DemandEntry[]>(client.from("demand").select("interest,locality,slot")),
    rows<Rows["totals"]>(client.rpc("demand_totals")),
    rows<Rows["people"]>(client.rpc("my_plan_people")),
    rows<ReconnectionRow[]>(client.rpc("my_reconnections")),
  ]);
  const plans = await readPlans([...new Set(places.flatMap((place) => place.stages?.plan_id ?? []))]);
  const hostIds = [...new Set(plans.map((plan) => plan.host_id))];
  const hosts = hostIds.length ? await rows<Rows["hosts"]>(client.from("profiles").select("id,first_name").in("id", hostIds)) : [];
  return { account, plans, outings: await outings, profile, places, saved, visits, demand, totals, hosts, people, reconnections };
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
      goodFor: "Anyone who’d enjoy it",
      bring: "Agree the details with your group.",
      cancellation: "Cancel any time before it starts so someone else can have the place.",
      attendeeIds: rows.people.flatMap((person) => (person.plan_id === row.id ? person.member_id : [])),
      stages: [toStage(first), ...rest.map(toStage)],
      ...(cancelled ? { cancelled } : {}),
    }];
  });

  const people: Record<string, Person> = {};
  const add = (id: string, name: string, note = "") => { people[id] ??= { id, name, note }; };
  rows.hosts.forEach((host) => { if (host.id !== me) add(host.id, host.first_name); });
  rows.people.forEach((person) => add(person.member_id, person.first_name));

  const reconnections: State["reconnections"] = {};
  for (const row of rows.reconnections) {
    const entry = (reconnections[row.plan_id] ??= { mutualIds: [], skipped: row.skipped });
    if (row.person_id && row.first_name) {
      entry.mutualIds.push(row.person_id);
      add(row.person_id, row.first_name);
    }
  }
  // The circle on screen belongs to the latest plan with a match
  const starts = new Map(rows.plans.map((plan) => [plan.id, Math.min(...plan.stages.map((stage) => Date.parse(stage.starts_at)))]));
  const matched = rows.reconnections.filter((row) => row.person_id).sort((a, b) => (starts.get(b.plan_id) ?? 0) - (starts.get(a.plan_id) ?? 0));
  const circle = matched.filter((row) => row.plan_id === matched[0]?.plan_id);
  const joined = circle[0]?.joined_circle ?? null;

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
    circle: joined === null ? "none" : joined ? "joined" : "declined",
    circleIds: circle.flatMap((row) => (row.person_joined_circle && row.person_id ? row.person_id : [])),
    visits,
  };
}
