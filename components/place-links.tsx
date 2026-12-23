import { googleHref, osmHref, type Place } from "@/lib/domain/nearby";

export function PlaceLinks({ place }: { place: Place }) {
  return (
    <>
      <p className="hint">We don’t know the opening hours, so check before you go.</p>
      <div className="links">
        <a href={googleHref(place)} target="_blank" rel="noreferrer">Hours and photos on Google Maps</a>
        <a href={osmHref(place)} target="_blank" rel="noreferrer">Something wrong? See OpenStreetMap</a>
      </div>
    </>
  );
}

/** OpenStreetMap’s licence asks for this wherever its places are shown */
export function PlacesCredit() {
  return <p className="hint">Places from <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap contributors</a>.</p>;
}
