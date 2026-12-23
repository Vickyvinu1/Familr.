import type { DemandEntry, Slot, State } from "./types";

export const SLOTS: Record<Slot, string> = {
  "saturday-morning": "Saturday mornings",
  "sunday-morning": "Sunday mornings",
  "weekday-evening": "Weekday evenings",
};

export type DemandTotal = DemandEntry & { label: string };

const key = (entry: DemandEntry) => `${entry.interest}/${entry.locality}/${entry.slot}`;

/** What a host sees: totals only, with small numbers hidden so nobody can be singled out. */
export function demandTotals(state: State): DemandTotal[] {
  const totals = new Map<string, DemandEntry & { count: number | null }>();
  for (const entry of [...state.requests, ...state.demand.map((own) => ({ ...own, count: 1 }))]) {
    const existing = totals.get(key(entry));
    totals.set(key(entry), { ...entry, count: existing ? (existing.count ?? 0) + (entry.count ?? 0) : entry.count });
  }
  return [...totals.values()]
    .sort((a, b) => (b.count ?? 0) - (a.count ?? 0))
    .map(({ count, ...entry }) => ({ ...entry, label: count === null || count < 3 ? "Fewer than 3 people" : `${count} people` }));
}
