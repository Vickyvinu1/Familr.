import { INTERESTS, LOCALITIES, type DemandEntry, type Preferences, type Slot, type State } from "./types";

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

/** A field someone set by hand, and what the filters said at the time */
type Override<T> = { value: T; against: T | null };
export type DemandOverrides = { [Field in keyof DemandEntry]?: Override<DemandEntry[Field]> };

const fromFilters = ({ interests, locality, availability }: Preferences): { [Field in keyof DemandEntry]: DemandEntry[Field] | null } => ({
  // Two interests don’t say which one someone would turn up for
  interest: interests.length === 1 ? interests[0]! : null,
  locality,
  slot: availability === "evenings" ? "weekday-evening" : "saturday-morning",
});

export type DemandForm = { entry: { [Field in keyof DemandEntry]: DemandEntry[Field] | null }; /** The filters moved on after someone set a field by hand */ differs: string | null };

/** Follows the filters, except where someone has chosen something else themselves. */
export function demandForm(preferences: Preferences, overrides: DemandOverrides): DemandForm {
  const filters = fromFilters(preferences);
  const moved = (field: "interest" | "locality") => {
    const own = overrides[field];
    return own && filters[field] !== own.against && filters[field] !== own.value ? filters[field] : null;
  };
  const [interest, locality] = [moved("interest"), moved("locality")];
  const now = [interest ? INTERESTS[interest as DemandEntry["interest"]].toLowerCase() : "", locality ? LOCALITIES[locality as DemandEntry["locality"]] : ""].filter(Boolean);
  return {
    entry: { interest: overrides.interest?.value ?? filters.interest, locality: overrides.locality?.value ?? filters.locality, slot: overrides.slot?.value ?? filters.slot },
    differs: now.length ? now.join(" in ") : null,
  };
}
export const override = <Field extends keyof DemandEntry>(preferences: Preferences, field: Field, value: DemandEntry[Field]): DemandOverrides =>
  ({ [field]: { value, against: fromFilters(preferences)[field] } });

export const demandSummary = ({ interest, locality, slot }: DemandEntry) => `${INTERESTS[interest].toLowerCase()} around ${LOCALITIES[locality]} on ${SLOTS[slot].toLowerCase().replace("saturday", "Saturday").replace("sunday", "Sunday")}`;
