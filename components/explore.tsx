"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { SLOTS } from "@/lib/domain/demand";
import { search } from "@/lib/domain/fit";
import {
  BUDGETS, COMPANY, INTERESTS, LOCALITIES,
  type Interest, type Locality, type Preferences, type Slot,
} from "@/lib/domain/types";
import { exploreHref, readPreferences } from "@/lib/preferences";
import { useFamilr } from "./familr-provider";
import { SelectField } from "./fields";
import { InterestTiles } from "./interest-tiles";
import { Loading } from "./loading";
import { OutingPreview, PlanPreview } from "./previews";

export function Explore() {
  const router = useRouter();
  const { state, actions, meta } = useFamilr();
  const linked = readPreferences(useSearchParams());
  const preferences = linked ?? state.preferences;
  const view = { ...state, preferences };
  const { plans, outings } = search(view, preferences);
  const count = plans.length + outings.length;

  // A shared link carries filters. Keep them, so plan pages explain the fit against the same choices.
  const linkedKey = linked ? JSON.stringify(linked) : null;
  useEffect(() => {
    if (meta.ready && linkedKey) actions.run({ type: "set-preferences", preferences: JSON.parse(linkedKey) });
  }, [actions, linkedKey, meta.ready]);

  if (meta.live && !meta.ready) return <Loading />;

  function change(update: Partial<Preferences>) {
    const next = { ...preferences, ...update };
    actions.run({ type: "set-preferences", preferences: next });
    router.replace(exploreHref(next), { scroll: false });
  }

  return (
    <div className="page">
      <h1>{preferences.interest ? `${INTERESTS[preferences.interest]}, your way` : "What do you feel like doing?"}</h1>
      <InterestTiles value={preferences.interest} onChange={(interest) => change({ interest })} />
      <form className="filters" aria-label="Filters" onSubmit={(event) => event.preventDefault()}>
        <SelectField label="Activity" value={preferences.interest ?? ""} options={INTERESTS} empty="Anything" onChange={(value) => change({ interest: value || null })} />
        <SelectField label="Area" value={preferences.locality ?? ""} options={LOCALITIES} empty="Anywhere" onChange={(value) => change({ locality: value || null })} />
        <SelectField label="Company" value={preferences.company} options={COMPANY} onChange={(value) => change({ company: value || "any" })} />
        <SelectField label="Budget each time" value={preferences.budget} options={BUDGETS} onChange={(value) => change({ budget: value || "any" })} />
      </form>
      <p className="muted" role="status">{count === 1 ? "1 suggestion" : `${count} suggestions`}</p>

      {count === 0 ? (
        <section className="empty">
          <h2>Nothing matches all of that yet</h2>
          <p>Try a different budget, or tell hosts what you’d join below.</p>
          <button type="button" className="button button-outline" onClick={() => change({ budget: "any", company: "any" })}>
            Clear budget and company
          </button>
        </section>
      ) : null}

      {plans.length ? (
        <section>
          <h2>{meta.live ? "With other people" : "With other people this week"}</h2>
          <ShortList items={plans.map((plan) => <PlanPreview key={plan.id} plan={plan} />)} />
        </section>
      ) : null}
      {outings.length ? (
        <section>
          <h2>On your own, any day</h2>
          <ShortList items={outings.map((outing) => <OutingPreview key={outing.id} outing={outing} />)} />
        </section>
      ) : null}
      {/* A new search starts the form from that search */}
      <SuggestTime key={`${preferences.interest}-${preferences.locality}`} preferences={preferences} />
    </div>
  );
}

const SHOWN = 9;
function ShortList({ items }: { items: ReactNode[] }) {
  const [all, setAll] = useState(false);
  return (
    <>
      <ul className="previews">{all ? items : items.slice(0, SHOWN)}</ul>
      {items.length > SHOWN && !all ? <button type="button" className="button button-outline" onClick={() => setAll(true)}>Show all {items.length}</button> : null}
    </>
  );
}

function SuggestTime({ preferences }: { preferences: Preferences }) {
  const { state, actions } = useFamilr();
  const [interest, setInterest] = useState<Interest>(preferences.interest ?? "badminton");
  const [locality, setLocality] = useState<Locality>(preferences.locality ?? "hsr");
  const [slot, setSlot] = useState<Slot>("saturday-morning");
  const sent = state.demand.some((entry) => entry.interest === interest && entry.locality === locality && entry.slot === slot);

  return (
    <section className="panel panel-sage">
      <h2>No good time for you?</h2>
      <p>Tell hosts what you’d join. They see only how many people asked, never your name, and you’re not committing to anything.</p>
      <form
        className="field-row"
        onSubmit={(event) => {
          event.preventDefault();
          actions.run(
            { type: "register-demand", entry: { interest, locality, slot } },
            { success: "Added. Hosts can now see that one more person is interested." },
          );
        }}
      >
        <SelectField label="I’d like" value={interest} options={INTERESTS} onChange={(value) => value && setInterest(value)} />
        <SelectField label="Around" value={locality} options={LOCALITIES} onChange={(value) => value && setLocality(value)} />
        <SelectField label="On" value={slot} options={SLOTS} onChange={(value) => value && setSlot(value)} />
        {sent ? <p className="sent">You’ve told hosts about this one.</p> : <button className="button button-outline" type="submit">Tell hosts</button>}
      </form>
    </section>
  );
}
