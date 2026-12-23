"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { AREA_CENTRES, FIRST_AREA, PLACE_KINDS, SEARCHABLE, type PlaceKind, type Point } from "@/lib/domain/places";
import { lookingFor } from "@/lib/domain/fit";
import { LOCALITIES, type Locality } from "@/lib/domain/types";
import type { MapsConfig } from "@/lib/maps/config";
import { createMap, loadGoogle, type MapHandle } from "@/lib/maps/google";
import { useFamilr } from "./familr-provider";
import { SelectField, TextField } from "./fields";
import { GooglePlace } from "./google-place";
import { Loading } from "./loading";
import { PlaceActions } from "./place-actions";

const RADIUS = 2500;
type Asked = { kind: PlaceKind; words: string };
type Status = "idle" | "loading" | "ready" | "failed";

export function Nearby({ maps }: { maps: MapsConfig | null }) {
  const { state, meta } = useFamilr();
  if (!meta.ready) return <Loading />;
  if (!maps) {
    return (
      <div className="page narrow">
        <h1>The map isn’t open yet</h1>
        <p className="lede">Explore still has plans to join and places to go on your own.</p>
        <Link className="button" href="/explore">Go to Explore</Link>
      </div>
    );
  }
  return <Map maps={maps} first={lookingFor(state).locality} />;
}

function Map({ maps, first }: { maps: MapsConfig; first: Locality | null }) {
  const { state } = useFamilr();
  const linked = useSearchParams().get("area");
  const [area, setArea] = useState<Locality>(linked && Object.hasOwn(LOCALITIES, linked) ? (linked as Locality) : first ?? FIRST_AREA);
  // Only ever here, in this page’s memory. Leaving the page forgets it.
  const [me, setMe] = useState<Point | null>(null);
  const [locating, setLocating] = useState<"" | "asking" | "refused">("");
  const [asked, setAsked] = useState<Asked | null>(null);
  const [words, setWords] = useState("");
  const [status, setStatus] = useState<Status>("idle");
  const [count, setCount] = useState(0);
  const [chosen, setChosen] = useState<string | null>(null);
  const boxes = { map: useRef<HTMLDivElement>(null), list: useRef<HTMLDivElement>(null) };
  const handle = useRef<MapHandle>(undefined);
  const chosenTitle = useRef<HTMLHeadingElement>(null);
  const { map: mapBox, list: listBox } = boxes;

  // The map is drawn once someone has asked for something, and searches again when they change it
  useEffect(() => {
    if (!asked) return;
    let stopped = false;
    const fail = () => { if (!stopped) setStatus("failed"); };
    setStatus("loading");
    setChosen(null);
    loadGoogle(maps.key, () => setStatus("failed")).then((google) => {
      if (stopped || !mapBox.current || !listBox.current) return;
      handle.current ??= createMap(google, { map: mapBox.current, list: listBox.current }, maps.mapId, {
        choose: setChosen,
        results: (found) => { setCount(found); setStatus("ready"); },
        error: () => setStatus("failed"),
      });
      const place = { centre: me ?? AREA_CENTRES[area], radius: RADIUS };
      handle.current.search(asked.words ? { ...place, words: asked.words } : { ...place, types: PLACE_KINDS[asked.kind].types });
    }).catch(fail);
    return () => { stopped = true; };
  }, [area, asked, listBox, mapBox, maps, me]);
  useEffect(() => () => { handle.current?.stop(); handle.current = undefined; }, []);
  useEffect(() => { if (chosen) chosenTitle.current?.focus(); }, [chosen]);

  function locate() {
    if (!("geolocation" in navigator)) return setLocating("refused");
    setLocating("asking");
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => { setLocating(""); setMe({ lat: coords.latitude, lng: coords.longitude }); },
      () => setLocating("refused"),
      { timeout: 10_000, maximumAge: 60_000 },
    );
  }

  const where = me ? "near you" : `around ${LOCALITIES[area]}`;
  const what = asked?.words ? `“${asked.words}”` : asked ? PLACE_KINDS[asked.kind].label : "";
  return (
    <div className="page">
      <header className="hello">
        <h1>What’s around you?</h1>
        <p className="lede">Start with what you feel like. Google shows what’s there, and you decide what’s worth keeping.</p>
      </header>
      <section className="near-ask" aria-label="Search nearby">
        <div className="actions" role="group" aria-label="What do you feel like?">
          {SEARCHABLE.map((kind) => (
            <button key={kind} type="button" className="button button-outline mood" aria-pressed={asked !== null && !asked.words && asked.kind === kind} onClick={() => { setWords(""); setAsked({ kind, words: "" }); }}>{PLACE_KINDS[kind].label}</button>
          ))}
        </div>
        <form className="near-words" onSubmit={(event) => { event.preventDefault(); if (words.trim()) setAsked({ kind: "other", words: words.trim() }); }}>
          <TextField label="Or in your own words" path="near-words" value={words} maxLength={80} placeholder="Pottery class" enterKeyHint="search" onValue={setWords} />
          <button className="button" type="submit">Search</button>
        </form>
        <div className="near-where">
          <SelectField label="Area" value={area} options={LOCALITIES} onChange={(value) => { if (value) { setMe(null); setArea(value); } }} />
          {me
            ? <button type="button" className="button button-quiet" onClick={() => setMe(null)}>Stop using my location</button>
            : <button type="button" className="button button-outline" aria-disabled={locating === "asking"} aria-describedby="near-privacy" onClick={locate}>{locating === "asking" ? "Finding you…" : "Use my location instead"}</button>}
        </div>
        {locating === "refused" ? <p role="alert">We couldn’t get your location. Choose an area instead.</p> : null}
        <p className="hint" id="near-privacy">
          Searching sends the area and what you’re looking for to Google, not your name. If you use your location, Google gets that too. familr never stores it or shows it to anyone. <Link href="/privacy">How we use your data</Link>
        </p>
      </section>

      {asked ? (
        <>
          <p className="muted" role="status">
            {status === "loading" ? `Looking for ${what} ${where}…` : status === "ready" ? (count ? `${what}: ${count} ${count === 1 ? "place" : "places"} ${where}.` : `Nothing for ${what} ${where}. Try other words or another area.`) : ""}
          </p>
          {status === "failed" ? (
            <section className="panel" role="alert">
              <h2>Google’s map isn’t answering</h2>
              <p>It may have reached today’s limit. Your saved places are safe, and Explore still works.</p>
              <div className="actions">
                <button type="button" className="button button-outline" onClick={() => setAsked({ ...asked })}>Try again</button>
                <Link className="button button-quiet" href="/explore">Go to Explore</Link>
              </div>
            </section>
          ) : null}
          <div className="near" hidden={status === "failed"}>
            <div className="near-map" ref={mapBox} role="region" aria-label={`Map ${where}`} />
            <div className="near-list" ref={listBox} role="region" aria-label="Results from Google" />
          </div>
          {chosen && status !== "failed" ? (
            <section className="panel near-chosen" aria-labelledby="near-chosen">
              <h2 id="near-chosen" ref={chosenTitle} tabIndex={-1}>The place you chose</h2>
              <GooglePlace key={chosen} id={chosen} maps={maps} />
              <PlaceActions key={`${chosen}-actions`} id={chosen} kind={asked.kind} />
              <button type="button" className="button button-quiet" onClick={() => setChosen(null)}>Close</button>
            </section>
          ) : count && status === "ready" ? <p>Choose a place in the list or on the map to save it.</p> : null}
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
