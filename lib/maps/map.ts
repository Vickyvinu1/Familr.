import type { Found } from "@/lib/domain/nearby";
import type { Point } from "@/lib/domain/places";

/** OpenFreeMap serves OpenStreetMap’s map without a key, a card or a limit. It draws its own credits. */
const STYLE = "https://tiles.openfreemap.org/styles/positron";
export type MapHandle = { show: (places: readonly Found[], centre: Point, me: boolean) => void; choose: (id: string | null) => void; stop: () => void };

/** The map is a picture of the list beside it, so it’s left out for keyboards and screen readers. Throws where a browser can’t draw it. */
export async function createMap(box: HTMLElement, centre: Point, onChoose: (id: string) => void): Promise<MapHandle> {
  const { LngLatBounds, Map, Marker, NavigationControl, setWorkerUrl } = await import("maplibre-gl");
  setWorkerUrl("/maplibre/maplibre-gl-worker.mjs");
  const map = new Map({ container: box, style: STYLE, center: centre, zoom: 13.5, cooperativeGestures: true, attributionControl: { compact: false }, dragRotate: false, pitchWithRotate: false });
  map.addControl(new NavigationControl({ showCompass: false }), "top-right");
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let markers: Array<{ id: string; marker: InstanceType<typeof Marker> }> = [];
  const pin = (className: string) => { const made = document.createElement("div"); made.className = className; return made; };
  return {
    show(places, middle, me) {
      markers.forEach(({ marker }) => marker.remove());
      const bounds = new LngLatBounds(middle, middle);
      markers = places.map((place) => {
        const element = pin("map-pin");
        element.addEventListener("click", () => onChoose(place.id));
        bounds.extend(place);
        return { id: place.id, marker: new Marker({ element, anchor: "bottom" }).setLngLat(place).addTo(map) };
      });
      if (me) markers.push({ id: "", marker: new Marker({ element: pin("map-me") }).setLngLat(middle).addTo(map) });
      map.fitBounds(bounds, { padding: 48, maxZoom: 16, animate: !still });
    },
    choose(id) { markers.forEach(({ id: each, marker }) => marker.getElement().classList.toggle("map-pin-chosen", each !== "" && each === id)); },
    stop() { map.remove(); },
  };
}
