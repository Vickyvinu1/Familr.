"use client";

import { useEffect, useState } from "react";
import { toPlace, type Place, type Row } from "@/lib/domain/nearby";

let loading: Promise<Place[]> | undefined;
/** Our own copy of what OpenStreetMap lists, fetched once when someone needs it. `npm run places` makes a new one. */
export function loadPlaces(): Promise<Place[]> {
  loading ??= fetch("/osm/places.json").then(async (response) => {
    if (!response.ok) throw new Error(`The place list answered ${response.status}`);
    return ((await response.json()) as { places: Row[] }).places.map(toPlace);
  });
  loading.catch(() => { loading = undefined; });
  return loading;
}

/** Names for places someone has kept. Undefined while loading, null when the list can’t be read. */
export function useKeptPlaces(needed: boolean): ReadonlyMap<string, Place> | null | undefined {
  const [places, setPlaces] = useState<ReadonlyMap<string, Place> | null>();
  useEffect(() => {
    if (!needed) return;
    let stopped = false;
    loadPlaces().then((all) => { if (!stopped) setPlaces(new Map(all.map((place) => [place.id, place]))); }, () => { if (!stopped) setPlaces(null); });
    return () => { stopped = true; };
  }, [needed]);
  return places;
}
