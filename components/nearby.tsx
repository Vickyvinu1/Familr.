"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { lookingFor } from "@/lib/domain/fit";
import { formatKm, fromCircles, isCovered, lookAround, typeLabel, type Found, type Place, type Recommended, type Wish } from "@/lib/domain/nearby";
import { PLACE_TYPES, type PlaceType } from "@/lib/domain/place-types";
import { AREA_CENTRES, FIRST_AREA, PLACE_KINDS, SEARCHABLE, type Point } from "@/lib/domain/places";
import { joinedCircles, seenTips } from "@/lib/domain/tips";
import { LOCALITIES, type Locality } from "@/lib/domain/types";
import { createMap, type MapHandle } from "@/lib/maps/map";
import { loadPlaces } from "@/lib/maps/places";
import { useFamilr } from "./familr-provider";
import { SelectField, TextField } from "./fields";
import { Loading } from "./loading";
import { PlaceActions } from "./place-actions";
import { AskSomeone } from "./share";
import { PlaceLinks, PlacesCredit } from "./place-links";

const PAGE = 15;

export function Nearby() {
  const { state, meta } = useFamilr();
  return meta.ready ? <Around first={lookingFor(state).locality} /> : <Loading />;
}

function Around({ first }: { first: Locality | null }) {
  const { state } = useFamilr();
  const params = useSearchParams();
  const linked = params.get("area");
  // A suggestion, a question or an invitation opens with its search already made
  const suggested = params.get("q")?.trim().slice(0, 80) ?? "";
  const kind = SEARCHABLE.find((each) => each === params.get("kind"));
  const [area, setArea] = useState<Locality>(linked && Object.hasOwn(LOCALITIES, linked) ? (linked as Locality) : first ?? FIRST_AREA);
  // Only ever here, in this page’s memory. Leaving the page forgets it.
  const [me, setMe] = useState<Point | null>(null);
  const [locating, setLocating] = useState<"" | "asking" | "refused" | "away">("");
  const [wish, setWish] = useState<Wish | null>(suggested ? { words: suggested } : kind ? { kind } : null);
  /** One place someone sent, until there’s a search */
  const [sent, setSent] = useState(params.get("place"));
  const [words, setWords] = useState(suggested);
  const [type, setType] = useState<PlaceType | "">("");
  const [shown, setShown] = useState(PAGE);
  const [chosen, setChosen] = useState<string | null>(params.get("place"));
  const [places, setPlaces] = useState<Place[] | "failed" | null>(null);

  const load = () => { setPlaces(null); loadPlaces().then(setPlaces, () => setPlaces("failed")); };
  useEffect(() => { if ((wish || sent) && places === null) load(); }, [places, sent, wish]);

  const centre = me ?? AREA_CENTRES[area];
  const around = useMemo(() => (wish && Array.isArray(places) ? lookAround(places, centre, wish) : null), [centre, places, wish]);
  const circles = joinedCircles(state);
  const all = useMemo(() => (wish && Array.isArray(places) ? fromCircles(places, seenTips(state), centre, wish) : []), [centre, places, state, wish]);
  const types = (Object.keys(PLACE_TYPES) as PlaceType[]).filter((each) => around?.found.some((place) => place.type === each) || all.some((place) => place.type === each));
  const matching = useMemo(() => around?.found.filter((place) => !type || place.type === type) ?? [], [around, type]);
  const recommended = useMemo(() => all.filter((place) => !type || place.type === type), [all, type]);
  const others = useMemo(() => matching.filter(({ id }) => !recommended.some((place) => place.id === id)), [matching, recommended]);
  const list = useMemo(() => others.slice(0, shown), [others, shown]);
  const drawn = useMemo(() => [...list, ...recommended], [list, recommended]);

  /** The place someone sent, or nothing if it has gone */
  const alone = useMemo(() => {
    const place = sent && Array.isArray(places) ? places.find(({ id }) => id === sent) : undefined;
    return place && !place.gone ? [{ ...place, km: 0 }] : [];
  }, [places, sent]);
  const one = alone[0];

  const fresh = () => { setSent(null); setType(""); setShown(PAGE); setChosen(null); };
  const ask = (next: Wish) => { fresh(); setWish(next); };

  function locate() {
    if (!("geolocation" in navigator)) return setLocating("refused");
    setLocating("asking");
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        const here = { lat: coords.latitude, lng: coords.longitude };
        if (!isCovered(here)) return setLocating("away");
        setLocating("");
        fresh();
        setMe(here);
      },
      () => setLocating("refused"),
      { timeout: 10_000, maximumAge: 60_000 },
    );
  }

  const where = me ? "near you" : `around ${LOCALITIES[area]}`;
  const what = wish ? ("kind" in wish ? PLACE_KINDS[wish.kind].label : `“${wish.words}”`) : "";
  const total = `${matching.length} ${matching.length === 1 ? "place" : "places"}`;
  return (
    <div className="page">
      <header className="hello">
        <h1>What’s around you?</h1>
        <p className="lede">Start with what you feel like. Keep the ones that sound like you.</p>
      </header>
      <section className="near-ask" aria-label="Search nearby">
        <div className="actions" role="group" aria-label="What do you feel like?">
          {SEARCHABLE.map((kind) => (
            <button key={kind} type="button" className="button button-outline mood" aria-pressed={wish !== null && "kind" in wish && wish.kind === kind} onClick={() => { setWords(""); ask({ kind }); }}>{PLACE_KINDS[kind].label}</button>
          ))}
        </div>
        <form className="near-words" onSubmit={(event) => { event.preventDefault(); if (words.trim()) ask({ words: words.trim() }); }}>
          <TextField label="Or in your own words" path="near-words" value={words} maxLength={80} placeholder="Bookshop" enterKeyHint="search" onValue={setWords} />
          <button className="button" type="submit">Search</button>
        </form>
        <div className="near-where">
          <SelectField label="Area" value={area} options={LOCALITIES} onChange={(value) => { if (value) { fresh(); setMe(null); setArea(value); } }} />
          {me
            ? <button type="button" className="button button-quiet" onClick={() => { fresh(); setMe(null); }}>Stop using my location</button>
            : <button type="button" className="button button-outline" aria-disabled={locating === "asking"} aria-describedby="near-privacy" onClick={locate}>{locating === "asking" ? "Finding you…" : "Use my location instead"}</button>}
        </div>
        {locating === "refused" ? <p role="alert">We couldn’t get your location. Choose an area instead.</p> : null}
        {locating === "away" ? <p role="alert">You’re outside the part of Bengaluru this map covers. Choose an area instead.</p> : null}
        <p className="hint" id="near-privacy">What you look for stays on your device unless you ask someone about it. The map’s background comes from OpenFreeMap, which sees the part of the city on your screen. That’s the part around you if you use your location. <Link href="/privacy">How we use your data</Link></p>
      </section>

      {sent ? (
        <>
          <p className="muted" role="status">{places === null ? "Finding the place…" : one ? `${one.name} is on the map.` : places === "failed" ? "" : "OpenStreetMap no longer lists that place, so it may have closed."}</p>
          {places === "failed" ? <Failed onRetry={load} /> : null}
          {one ? (
            <div className="near">
              <Picture places={alone} centre={one} me={false} chosen={chosen} onChoose={setChosen} />
              <div className="near-list"><ul><Row place={one} open={chosen === one.id} onToggle={() => setChosen(chosen === one.id ? null : one.id)} /></ul><PlacesCredit /></div>
            </div>
          ) : null}
        </>
      ) : null}
      {wish && !sent ? (
        <>
          <p className="muted" role="status">
            {places === null ? `Looking for ${what} ${where}…` : around ? (matching.length ? `${what}: ${total} ${around.wide ? `within 7 km ${me ? "of you" : `of ${LOCALITIES[area]}`}, as there are few close by` : where}.` : `OpenStreetMap lists nothing for ${what} ${where}. Try other words or another area.`) : ""}
          </p>
          {places === "failed" ? (
            <Failed onRetry={load} />
          ) : null}
          {types.length > 1 ? (
            <div className="near-types"><SelectField label="Show" value={type} options={Object.fromEntries(types.map((each) => [each, PLACE_TYPES[each][1]])) as Record<PlaceType, string>} empty="Everything" onChange={(value) => { setType(value as PlaceType | ""); setShown(PAGE); setChosen(null); }} /></div>
          ) : null}
          {circles.length && Array.isArray(places) && !all.length ? <p className="hint">Nobody in your circles has recommended anything here yet. Open a place and choose “Recommend to a circle” to be the first.</p> : null}
          {state.member ? <AskSomeone wish={wish} area={me ? null : area} /> : null}
          {drawn.length ? (
            <div className="near">
              <Picture places={drawn} centre={centre} me={me !== null} chosen={chosen} onChoose={setChosen} />
              <div className="near-list">
                {recommended.length ? (
                  <section className="near-circles">
                    <h2>From your circles</h2>
                    <p className="hint">They have round green pins on the map.</p>
                    <ul>{recommended.map((place) => <Row key={place.id} place={place} open={chosen === place.id} onToggle={() => setChosen(chosen === place.id ? null : place.id)} />)}</ul>
                  </section>
                ) : null}
                {recommended.length && list.length ? <h2>Everything else</h2> : null}
                <ul>{list.map((place) => <Row key={place.id} place={place} open={chosen === place.id} onToggle={() => setChosen(chosen === place.id ? null : place.id)} />)}</ul>
                {others.length > shown ? <button type="button" className="button button-outline" onClick={() => setShown(shown + PAGE)}>Show {Math.min(PAGE, others.length - shown)} more</button> : null}
                <PlacesCredit />
              </div>
            </div>
          ) : null}
        </>
      ) : null}
      <div className="links">
        {state.myPlaces.length ? <Link href="/places">Your places ({state.myPlaces.length})</Link> : null}
        <Link href="/explore">Plans and places on familr</Link>
        <Link href="/ask">Not sure? Talk it through</Link>
      </div>
    </div>
  );
}

function Failed({ onRetry }: { onRetry: () => void }) {
  return (
    <section className="panel" role="alert">
      <h2>We couldn’t open the list of places</h2>
      <p>Check your connection. Your saved places are safe.</p>
      <div className="actions"><button type="button" className="button button-outline" onClick={onRetry}>Try again</button><Link className="button button-quiet" href="/explore">Go to Explore</Link></div>
    </section>
  );
}

/** Where the listed places are. Without it, the list still does everything. */
function Picture({ places, centre, me, chosen, onChoose }: { places: readonly (Found | Recommended)[]; centre: Point; me: boolean; chosen: string | null; onChoose: (id: string) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const start = useRef(centre);
  const [map, setMap] = useState<MapHandle | "failed" | null>(null);
  useEffect(() => {
    let stopped = false;
    let made: MapHandle | undefined;
    createMap(box.current!, start.current, onChoose).then((handle) => { if (stopped) return handle.stop(); made = handle; setMap(handle); }, () => { if (!stopped) setMap("failed"); });
    return () => { stopped = true; made?.stop(); };
  }, [onChoose]);
  const drawn = map !== null && map !== "failed" ? map : null;
  useEffect(() => { drawn?.show(places, centre, me); }, [centre, drawn, me, places]);
  useEffect(() => { drawn?.choose(chosen); }, [chosen, drawn, places]);
  return map === "failed" ? <p className="near-map near-map-missing">This browser can’t draw the map. The list has every place.</p> : <div className="near-map" ref={box} />;
}

function Row({ place, open, onToggle }: { place: Found | Recommended; open: boolean; onToggle: () => void }) {
  const { state } = useFamilr();
  const row = useRef<HTMLLIElement>(null);
  const circle = (id: string) => state.social.circles.find((each) => each.id === id)?.name;
  // Choosing on the map opens a row that may be out of sight
  useEffect(() => { if (open) row.current?.scrollIntoView({ block: "nearest" }); }, [open]);
  return (
    <li ref={row}>
      <h3><button type="button" className="near-row" aria-expanded={open} onClick={onToggle}><span>{place.name}</span><span className="muted">{typeLabel(place)}{place.km ? `, ${formatKm(place.km)}` : ""}</span></button></h3>
      {"tips" in place ? place.tips.map((tip) => (
        <p key={`${tip.circleId}-${tip.by?.id ?? "you"}`} className="near-tip"><strong>{tip.by?.name ?? "You"}</strong> in {circle(tip.circleId)}{tip.note ? `: ${tip.note}` : ""}</p>
      )) : null}
      {open ? (
        <div className="near-open">
          <PlaceActions id={place.id} kind={place.kind} name={place.name} />
          <PlaceLinks place={place} />
        </div>
      ) : null}
    </li>
  );
}
