"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import type { Place } from "@/lib/domain/nearby";
import { PLACE_KINDS, beenPlaces, savedPlaces, toDo, type MyPlace } from "@/lib/domain/places";
import { findOuting, findPlan, isPast } from "@/lib/domain/selectors";
import { formatShortDate } from "@/lib/domain/time";
import type { Outing, Plan } from "@/lib/domain/types";
import { useKeptPlaces } from "@/lib/maps/places";
import { sceneFor } from "@/lib/scenes";
import { useFamilr } from "./familr-provider";
import { Loading } from "./loading";
import { PlaceActions } from "./place-actions";
import { PlaceLinks } from "./place-links";
import { Scene } from "./scene";

const FIRST_SHOWN = 6;
type Names = ReadonlyMap<string, Place> | null | undefined;
type Own = { key: string; item: Plan | Outing; fact: string };

export function MyPlaces() {
  const { state, actions, meta } = useFamilr();
  const names = useKeptPlaces(state.myPlaces.length > 0);
  if (!meta.ready) return <Loading />;
  const own = (id: string) => findOuting(state, id);
  const planned: Own[] = state.social.intentions.flatMap(({ outingId, date }) => { const item = own(outingId); return item ? [{ key: `${outingId}-${date}`, item, fact: formatShortDate(date) }] : []; });
  const saved: Own[] = state.saved.flatMap((id) => { const plan = findPlan(state, id); const item = plan && isPast(state, plan) ? undefined : plan ?? own(id); return item ? [{ key: id, item, fact: "Saved on familr" }] : []; });
  const been: Own[] = Object.entries(state.visits).flatMap(([id, dates]) => { const item = own(id); return item && dates.length ? [{ key: id, item, fact: `Last on ${formatShortDate(dates.at(-1)!)}` }] : []; });
  const nothing = state.myPlaces.length + planned.length + saved.length + been.length === 0;
  return (
    <div className="page">
      <header className="hello">
        <h1>Your places</h1>
        <p className="lede">What you’ve saved, what you want to do, and where you’ve been. Only you can see this.</p>
        <Link className="button near-link" href="/nearby">Find places on a map</Link>
      </header>
      {nothing ? (
        <section className="empty">
          <h2>Nothing here yet</h2>
          <p>Save a place that sounds like you. One good place you go back to is worth more than ten you never see.</p>
          <div className="actions">
            <Link className="button button-outline" href="/explore">Look on Explore</Link>
            {state.member || !meta.live ? null : <button type="button" className="button button-quiet" onClick={actions.signIn}>Sign in to see yours</button>}
          </div>
        </section>
      ) : null}
      <Part title="To do" places={toDo(state)} own={planned} names={names} />
      <Part title="Saved" places={savedPlaces(state)} own={saved} names={names} />
      <Part title="Been" places={beenPlaces(state)} own={been} names={names} />
    </div>
  );
}

function Part({ title, places, own, names }: { title: string; places: MyPlace[]; own: Own[]; names: Names }): ReactNode {
  const [all, setAll] = useState(false);
  if (!places.length && !own.length) return null;
  return (
    <section>
      <h2>{title}</h2>
      {places.length ? (
        <ul className="my-places">
          {(all ? places : places.slice(0, FIRST_SHOWN)).map((place) => {
            const known = names?.get(place.id);
            const name = known?.name ?? PLACE_KINDS[place.kind].unnamed;
            return (
              <li key={place.id} className="panel">
                <h3>{name}</h3>
                {place.note ? <p>{place.note}</p> : null}
                {known?.gone ? <p className="muted">OpenStreetMap no longer lists it, so it may have closed.</p> : names === null ? <p className="muted">We couldn’t load its name. Try again when you’re connected.</p> : null}
                <PlaceActions id={place.id} kind={place.kind} name={name} />
                {known ? <PlaceLinks place={known} /> : null}
              </li>
            );
          })}
        </ul>
      ) : null}
      {places.length > FIRST_SHOWN && !all ? <button type="button" className="button button-outline" onClick={() => setAll(true)}>Show all {places.length}</button> : null}
      {own.length ? <ul className="thumbs">{own.map(({ key, item, fact }) => <li key={key}><Scene name={sceneFor(item)} sizes="6rem" /><div><Link href={`/plans/${item.id}`}>{item.title}</Link><p className="muted">{fact}</p></div></li>)}</ul> : null}
    </section>
  );
}
