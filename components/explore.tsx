"use client";

import { MapPinIcon } from "@phosphor-icons/react/dist/ssr/MapPin";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { demandForm, demandSummary, override, SLOTS, type DemandOverrides } from "@/lib/domain/demand";
import { countText, lookingFor, search, waysToWiden } from "@/lib/domain/fit";
import {
  AVAILABILITY, BUDGETS, COMPANY, INTERESTS, LOCALITIES,
  type DemandEntry, type Interest, type Outing, type Plan, type Preferences, type State,
} from "@/lib/domain/types";
import { routesFor } from "@/lib/domain/wants";
import { exploreHref, isBlank, readPreferences } from "@/lib/preferences";
import { bucket } from "@/lib/analytics/events";
import { useFamilr } from "./familr-provider";
import { SelectField } from "./fields";
import { FoodFields } from "./food-fields";
import { InterestTiles } from "./interest-tiles";
import { Loading } from "./loading";
import { OutingPreview, PlanPreview } from "./previews";

const SETTLED_MS = 1200;
const count = ({ plans, outings, alone = [] }: { plans: unknown[]; outings: unknown[]; alone?: unknown[] }) => plans.length + outings.length + alone.length;

export function Explore({ mapOpen }: { mapOpen: boolean }) {
  const router = useRouter();
  const { state, actions, meta } = useFamilr();
  const params = useSearchParams();
  const known = lookingFor(state);
  const linked = readPreferences(params, known);
  const preferences = linked ?? known;
  // Other areas are on the page, apart from what matches, until someone puts them away
  const wider = params.get("wider") !== "0";
  const view = { ...state, search: preferences };
  const results = search(view, preferences);
  const { plans, outings, alone, unconfirmed, elsewhere } = results;
  const found = count({ plans, outings });

  // A shared link carries filters. Keep them, so plan pages explain the fit against the same choices.
  const linkedKey = linked ? JSON.stringify(linked) : null;
  useEffect(() => {
    if (meta.ready && linkedKey) actions.run({ type: "set-search", preferences: JSON.parse(linkedKey) });
  }, [actions, linkedKey, meta.ready]);

  // A search counts once someone stops changing it
  const searchKey = JSON.stringify(preferences);
  const category = preferences.interests.length === 1 ? preferences.interests[0]! : preferences.interests.length ? "several" : "any";
  useEffect(() => {
    if (!meta.ready) return;
    const timer = setTimeout(() => {
      actions.track("search_completed", { surface: "explore", category, results: bucket(found) }, searchKey);
      if (found === 0) actions.track("no_exact_match", { surface: "explore", category }, searchKey);
    }, SETTLED_MS);
    return () => clearTimeout(timer);
  }, [actions, category, found, meta.ready, searchKey]);

  if (!meta.ready) return <Loading />;

  const show = (next: Preferences, wide: boolean) => {
    const href = exploreHref(next);
    router.replace(wide ? href : `${href}${href.includes("?") ? "&" : "?"}wider=0`, { scroll: false });
  };
  function change(update: Partial<Preferences>) {
    const next = { ...preferences, ...update };
    actions.run({ type: "set-search", preferences: next });
    show(next, wider);
  }
  const { interests } = preferences;
  const toggle = (interest: Interest) => change({ interests: interests.includes(interest) ? interests.filter((each) => each !== interest) : [...interests, interest] });
  const places = preferences.locality ? LOCALITIES[preferences.locality] : "";
  const usual = JSON.stringify(preferences) === JSON.stringify(state.preferences);
  const routes = routesFor(state, preferences);

  return (
    <div className="page">
      <h1>{interests.length === 1 ? `${INTERESTS[interests[0]!]}, your way` : "What do you feel like doing?"}</h1>
      <InterestTiles value={interests} onToggle={toggle} />
      <form className="filters" aria-label="Filters" onSubmit={(event) => event.preventDefault()}>
        <SelectField label="Activity" value={interests.length === 1 ? interests[0]! : ""} options={INTERESTS} empty={interests.length ? `${interests.length} chosen above` : "Anything"} onChange={(value) => change({ interests: value ? [value] : [] })} />
        <SelectField label="Area" value={preferences.locality ?? ""} options={LOCALITIES} empty="Anywhere" onChange={(value) => change({ locality: value || null })} />
        <SelectField label="Company" value={preferences.company} options={COMPANY} onChange={(value) => change({ company: value || "any" })} />
        <SelectField label="Budget each time" value={preferences.budget} options={BUDGETS} onChange={(value) => change({ budget: value || "any" })} />
      </form>
      <details className="more-choices">
        <summary>{preferences.availability === "any" ? "Add when you’re free" : `Free ${AVAILABILITY[preferences.availability].toLowerCase()}`}</summary>
        <div className="field-row">
          <SelectField label="When you’re free" value={preferences.availability} options={AVAILABILITY} onChange={(value) => change({ availability: value || "any" })} />
        </div>
      </details>
      {interests.includes("food") ? (
        <details className="more-choices">
          <summary>{preferences.food.mode || preferences.food.cuisines.length || preferences.food.diets.length ? "Change what kind of food" : "Say what kind of food"}</summary>
          <FoodFields value={preferences.food} onChange={(food) => change({ food })} />
        </details>
      ) : null}
      {mapOpen ? <Link className="button button-outline near-link" href={preferences.locality ? `/nearby?area=${preferences.locality}` : "/nearby"}><MapPinIcon size={20} aria-hidden="true" />See what’s around on a map</Link> : null}
      <p className="muted" role="status">{found === 1 ? "1 suggestion" : `${found} suggestions`}{found ? `: ${countText(view, results)}.` : places ? ` in ${places}` : ""}</p>

      {found === 0 ? <Nothing state={view} preferences={preferences} alone={alone.length > 0} onChange={change} /> : null}

      {plans.length ? (
        <section>
          <h2>{meta.live ? "With other people" : "With other people this week"}</h2>
          <Items items={plans} />
        </section>
      ) : null}
      {outings.length ? (
        <section>
          <h2>On your own, any day</h2>
          <Items items={outings} />
        </section>
      ) : null}
      {alone.length ? (
        <section>
          <h2>Or go on your own</h2>
          <p>You asked for a small group, so these aren’t counted above. They fit everything else.</p>
          <Items items={alone} />
        </section>
      ) : null}
      {unconfirmed.length ? (
        <section>
          <h2>Check these first</h2>
          <p>They fit your area and budget, but we don’t know enough about the food to say they match.</p>
          <Items items={unconfirmed} />
        </section>
      ) : null}
      {places && count(elsewhere) ? (
        wider ? (
          <section>
            <h2>In other areas</h2>
            <p>Outside {places}, with everything else you chose the same. Check the travel time first.</p>
            {elsewhere.plans.length + elsewhere.outings.length ? <Items items={[...elsewhere.plans, ...elsewhere.outings]} /> : null}
            {elsewhere.alone.length ? <><p>Or go on your own there. These fit everything except the small group.</p><Items items={elsewhere.alone} /></> : null}
            <button type="button" className="button button-quiet" onClick={() => show(preferences, false)}>Only show {places}</button>
          </section>
        ) : (
          <button
            type="button"
            className="button button-outline see-other"
            onClick={() => {
              actions.track("alternative_opened", { surface: "explore", category }, searchKey);
              show(preferences, true);
            }}
          >
            See other areas ({count(elsewhere)})
          </button>
        )
      ) : null}
      {routes.length ? (
        <section>
          <h2>You also asked about</h2>
          <ul className="simple-list">{routes.map(({ href, text, link }) => <li key={href}><p>{text} <Link href={href}>{link}</Link></p></li>)}</ul>
        </section>
      ) : null}
      {usual || isBlank(preferences) ? null : <button type="button" className="button button-quiet keep" onClick={() => actions.run({ type: "set-preferences", preferences }, { success: "Kept. Home will use these from now on." })}>Keep these as my usual choices</button>}
      <SuggestTime preferences={preferences} />
    </div>
  );
}

const SHOWN = 9;
function Items({ items }: { items: Array<Plan | Outing> }) {
  const [all, setAll] = useState(false);
  return (
    <>
      <ul className="previews">{(all ? items : items.slice(0, SHOWN)).map((item): ReactNode => ("stages" in item ? <PlanPreview key={item.id} plan={item} /> : <OutingPreview key={item.id} outing={item} />))}</ul>
      {items.length > SHOWN && !all ? <button type="button" className="button button-outline" onClick={() => setAll(true)}>Show all {items.length}</button> : null}
    </>
  );
}

/** Says what would help, and only offers what really finds something. */
function Nothing({ state, preferences, alone, onChange }: { state: State; preferences: Preferences; alone: boolean; onChange: (update: Partial<Preferences>) => void }) {
  const ways = waysToWiden(state, preferences).filter(({ key }) => key !== "area");
  const food = preferences.interests.includes("food") ? state.social.communities.find(({ interest }) => interest === "food") : undefined;
  return (
    <section className="empty">
      <h2>Nothing matches all of that yet</h2>
      <p>Try a different budget, or tell hosts what you’d join below.{ways.length ? " Changing one thing would help. Everything else stays as you set it." : alone ? " There are places below you could go alone." : ""}</p>
      <div className="actions">
        <button type="button" className="button button-outline" onClick={() => onChange({ budget: "any", company: "any" })}>Clear budget and company</button>
        {ways.map(({ key, label, change, count: more }) => <button key={key} type="button" className="button button-outline" onClick={() => onChange(change)}>{label} ({more})</button>)}
      </div>
      <div className="links">
        {food ? <Link href={`/community/${food.id}`}>Ask {food.name}</Link> : null}
        <Link href="/create">{preferences.interests[0] === "food" ? "Plan a meal others can join" : "Make a plan others can join"}</Link>
      </div>
    </section>
  );
}

/** Follows the search above, except for whatever someone has set here by hand. */
function SuggestTime({ preferences }: { preferences: Preferences }) {
  const { state, actions } = useFamilr();
  const [own, setOwn] = useState<DemandOverrides>({});
  const [missing, setMissing] = useState(false);
  const { entry, differs } = demandForm(preferences, own);
  const { interest, locality, slot } = entry;
  const complete: DemandEntry | null = interest && locality && slot ? { interest, locality, slot } : null;
  const sent = complete && state.demand.some((each) => each.interest === interest && each.locality === locality && each.slot === slot);
  const set = <Field extends keyof DemandEntry>(field: Field, value: DemandEntry[Field] | "") => {
    setMissing(false);
    if (value) setOwn((current) => ({ ...current, ...override(preferences, field, value) }));
  };

  return (
    <section className="panel panel-sage" id="ask-hosts">
      <h2>No good time for you?</h2>
      <p>Tell hosts what you’d join. They see only how many people asked, never your name, and you’re not committing to anything.</p>
      <form
        className="stack"
        onSubmit={(event) => {
          event.preventDefault();
          if (!complete) return setMissing(true);
          actions.run({ type: "register-demand", entry: complete }, { success: "Added. Hosts can now see that one more person is interested." });
        }}
      >
        <div className="field-row">
          <SelectField label="I’d like" value={interest ?? ""} options={INTERESTS} empty={interest ? undefined : "Choose an activity"} onChange={(value) => set("interest", value)} />
          <SelectField label="Around" value={locality ?? ""} options={LOCALITIES} empty={locality ? undefined : "Choose an area"} onChange={(value) => set("locality", value)} />
          <SelectField label="On" value={slot ?? ""} options={SLOTS} onChange={(value) => set("slot", value)} />
          {sent ? <p className="sent">You’ve told hosts about this one.</p> : <button className="button button-outline" type="submit">Tell hosts</button>}
        </div>
        {differs ? (
          <p>
            You’re searching for {differs} above, and this is set to something else.{" "}
            <button type="button" className="button button-quiet" onClick={() => setOwn(({ slot: kept }) => (kept ? { slot: kept } : {}))}>Use current filters</button>
          </p>
        ) : null}
        {missing && !complete ? <p className="field-error" role="alert">Choose {[interest ? "" : "an activity", locality ? "" : "an area"].filter(Boolean).join(" and ")} first.</p> : null}
        {complete ? <p>{sent ? "You’ve asked for" : "You’re asking for"} {demandSummary(complete)}.</p> : null}
      </form>
    </section>
  );
}
