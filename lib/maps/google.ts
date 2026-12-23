import type { Point } from "@/lib/domain/places";

// The few parts of Google’s map that familr uses. Google’s place panels are still experimental, so all of it is kept in this file.

export type GooglePlace = { id: string; location?: unknown };
type Library = Record<string, new (options?: object) => unknown>;
type Google = { maps: { importLibrary: (name: string) => Promise<Library> } };
type Bounds = { extend: (point: unknown) => void };
type MapElement = HTMLElement & { innerMap?: { fitBounds: (bounds: unknown, padding?: number) => void; setOptions: (options: object) => void } };
type SearchElement = HTMLElement & { places?: GooglePlace[] };
type Marker = HTMLElement & { map: unknown };

export type Search = { centre: Point; radius: number } & ({ words: string } | { types: readonly string[] });

const LOAD_MS = 15_000;
const SHOWN = 6;
const ANSWER_MS = 15_000;
let loading: Promise<Google> | undefined;
/** Google says so once. After that, trying again on the same page can’t work. */
let refused = false;

/** Google’s script loads when someone opens the map, and never before. */
export function loadGoogle(key: string, onRefused: () => void): Promise<Google> {
  const page = window as unknown as { google?: Google; familrMap?: () => void; gm_authFailure?: () => void };
  page.gm_authFailure = () => { refused = true; onRefused(); };
  if (refused) return Promise.reject(new Error("Google refused the key"));
  loading ??= new Promise<Google>((resolve, reject) => {
    const script = document.createElement("script");
    const fail = () => { loading = undefined; script.remove(); reject(new Error("Google Maps didn’t load")); };
    const timer = setTimeout(fail, LOAD_MS);
    page.familrMap = () => { clearTimeout(timer); resolve(page.google!); };
    script.src = `https://maps.googleapis.com/maps/api/js?${new URLSearchParams({ key, v: "weekly", loading: "async", callback: "familrMap", language: "en", region: "IN" })}`;
    script.async = true;
    script.onerror = () => { clearTimeout(timer); fail(); };
    document.head.append(script);
  }).then(async (google) => {
    await Promise.all(["maps", "marker", "places", "core"].map((name) => google.maps.importLibrary(name)));
    return google;
  });
  return loading;
}

const element = <T extends HTMLElement>(name: string, attributes: Record<string, string> = {}, ...children: Node[]): T => {
  const made = document.createElement(name) as T;
  Object.entries(attributes).forEach(([key, value]) => made.setAttribute(key, value));
  made.append(...children);
  return made;
};

/** One place, drawn by Google with its credit. */
export function placeCard(id: string, onReady: () => void, onError: () => void): HTMLElement {
  const card = element("gmp-place-details-compact", { orientation: "horizontal" }, element("gmp-place-details-place-request", { place: id }), element("gmp-place-standard-content"));
  card.addEventListener("gmp-load", onReady);
  for (const name of ["gmp-error", "gmp-requesterror"]) card.addEventListener(name, onError);
  return card;
}

export type MapHandle = { search: (search: Search) => void; stop: () => void };

/** A map beside a list of results. Both are Google’s. Choosing in either tells the page which place it was. */
export function createMap(google: Google, { map: mapBox, list }: { map: HTMLElement; list: HTMLElement }, mapId: string, on: { choose: (id: string) => void; results: (count: number) => void; error: () => void }): MapHandle {
  let markers: Marker[] = [];
  let current = 0;
  let waiting: ReturnType<typeof setTimeout> | undefined;
  const map = element<MapElement>("gmp-map", { "map-id": mapId, zoom: "14" });
  mapBox.replaceChildren(map);
  const clear = () => { markers.forEach((marker) => { marker.map = null; }); markers = []; };

  async function mark(places: GooglePlace[], turn: number) {
    const [{ AdvancedMarkerElement }, { LatLngBounds }] = await Promise.all([google.maps.importLibrary("marker"), google.maps.importLibrary("core")]);
    if (turn !== current || !AdvancedMarkerElement || !LatLngBounds) return;
    const bounds = new LatLngBounds() as Bounds;
    places.forEach((place, index) => {
      if (!place.location) return;
      const marker = new AdvancedMarkerElement({ map: map.innerMap, position: place.location, title: `Result ${index + 1}`, gmpClickable: true }) as Marker;
      marker.addEventListener("gmp-click", () => on.choose(place.id));
      markers.push(marker);
      bounds.extend(place.location);
    });
    map.innerMap?.setOptions({ clickableIcons: false, mapTypeControl: false, streetViewControl: false });
    if (markers.length) map.innerMap?.fitBounds(bounds, 48);
  }

  return {
    search(search) {
      const turn = ++current;
      clear();
      clearTimeout(waiting);
      waiting = setTimeout(() => { if (turn === current) on.error(); }, ANSWER_MS);
      Object.assign(map, { center: search.centre });
      const area = { center: search.centre, radius: search.radius };
      const request = "words" in search
        ? Object.assign(element("gmp-place-text-search-request", { "max-result-count": String(SHOWN) }), { textQuery: search.words, locationBias: area })
        : Object.assign(element("gmp-place-nearby-search-request", { "max-result-count": String(SHOWN) }), { includedTypes: [...search.types], locationRestriction: area });
      const results = element<SearchElement>("gmp-place-search", { selectable: "" }, element("gmp-place-standard-content"), request);
      results.addEventListener("gmp-load", () => {
        if (turn !== current) return;
        clearTimeout(waiting);
        const places = results.places ?? [];
        on.results(places.length);
        void mark(places, turn).catch(() => {});
      });
      results.addEventListener("gmp-select", (event) => { const id = (event as Event & { place?: GooglePlace }).place?.id; if (id && turn === current) on.choose(id); });
      for (const name of ["gmp-error", "gmp-requesterror"]) results.addEventListener(name, () => { if (turn === current) on.error(); });
      list.replaceChildren(results);
    },
    stop() {
      current++;
      clearTimeout(waiting);
      clear();
      mapBox.replaceChildren();
      list.replaceChildren();
    },
  };
}
