// Makes public/osm/places.json, our copy of the places OpenStreetMap lists in Bengaluru. Run it every month or two: npm run places
// It reads about 80 map tiles from OpenFreeMap, whose terms allow downloads of up to 3,000. The result stays under OpenStreetMap’s licence, the ODbL.
import { readFileSync, writeFileSync } from "node:fs";
import { VectorTile } from "@mapbox/vector-tile";
import { PbfReader } from "pbf";
import { COVERED, PLACE_TYPES, type PlaceType } from "../lib/domain/place-types.ts";

const FILE = new URL("../public/osm/places.json", import.meta.url);
const AGENT = { "User-Agent": "osm-place-list/1.0" };
const ZOOM = 14;
const ALIASES: Record<string, PlaceType> = {
  books: "books", soccer: "football", "soccer;football": "football", cricket_nets: "cricket", swimming: "swimming_pool", field_hockey: "hockey", skateboard: "skating", roller_skating: "skating",
  golf_course: "golf", fitness_centre: "gym", fitness: "gym", musical_instrument: "music", tea: "coffee", pastry: "bakery",
};
/** Words in a name that say more than its tag does */
const BY_NAME: Array<[RegExp, PlaceType]> = [
  [/bowling/i, "bowling_alley"], [/badminton/i, "badminton"], [/\byog(a|ic|ashala)/i, "yoga"], [/\b(gym|fitness)\b/i, "gym"], [/swimming/i, "swimming_pool"], [/tennis court|tennis academy/i, "tennis"], [/climbing/i, "climbing"],
  [/escape|mystery rooms|breakout/i, "escape_game"],
];
/** Descriptions, not names. Nobody can find “Tennis Court”. */
const VAGUE = /^(the )?((tennis|badminton|basketball|volleyball|squash|football|cricket)( court| ground| nets?)?( \d+)?|play ?ground|ground|park|garden|tank|immersion tank|lake|pond|club ?house.*|swimming pool|gym|temple|cafe|restaurant|bakery|hotel|children.?s park|childrens? play.*|library|canteen|food court|cinema|k\d+|open air theatre|amphitheatre|auditorium( \d+)?|sports complex|.*\b(circle|party hall|function hall|convention cent.*|reserved forest))$/i;

type Row = [id: string, name: string, type: PlaceType, lat: number, lng: number, gone?: 1];

function typeOf(properties: Record<string, unknown>, name: string, layer: string): PlaceType | null {
  if (layer === "water_name") return /pool/i.test(name) ? "swimming_pool" : properties.class === "lake" ? "lake" : null;
  const tag = String(properties.subclass ?? "");
  // Halls for weddings share this tag with places where people make and learn things
  if (tag === "community_centre") return /maker/i.test(name) ? "makerspace" : /cultur|kala|international cent/i.test(name) ? "culture" : null;
  const type = ALIASES[tag] ?? (Object.hasOwn(PLACE_TYPES, tag) ? (tag as PlaceType) : null);
  if (!type) return null;
  const [kind] = PLACE_TYPES[type];
  return (kind === "sport" || kind === "fun" ? BY_NAME.find(([words]) => words.test(name))?.[1] : null) ?? type;
}

/** OpenMapTiles puts the kind of map object in the last digit of its number */
const idOf = (id: number) => { const kind = ({ 1: "n", 2: "w", 3: "r", 4: "r" } as Record<number, string>)[id % 10]; return kind ? `osm-${kind}${String(Math.floor(id / 10)).padStart(5, "0")}` : null; };
const column = (lng: number) => Math.floor(((lng + 180) / 360) * 2 ** ZOOM);
const row = (lat: number) => Math.floor(((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * 2 ** ZOOM);

const { tiles: [address] } = (await (await fetch("https://tiles.openfreemap.org/planet", { headers: AGENT })).json()) as { tiles: string[] };
const found = new Map<string, Row>();
for (let x = column(COVERED.west); x <= column(COVERED.east); x++) {
  for (let y = row(COVERED.north); y <= row(COVERED.south); y++) {
    const response = await fetch(address!.replace("{z}", String(ZOOM)).replace("{x}", String(x)).replace("{y}", String(y)), { headers: AGENT });
    if (!response.ok) throw new Error(`Tile ${x}/${y} answered ${response.status}`);
    const tile = new VectorTile(new PbfReader(new Uint8Array(await response.arrayBuffer())));
    for (const name of ["poi", "water_name"]) {
      const layer = tile.layers[name];
      for (let index = 0; index < (layer?.length ?? 0); index++) {
        const feature = layer!.feature(index);
        const label = String(feature.properties["name:en"] ?? feature.properties.name ?? "").replace(/\s+/g, " ").trim();
        const type = typeOf(feature.properties, label, name);
        const id = idOf(feature.id ?? 0);
        const shape = feature.toGeoJSON(x, y, ZOOM).geometry;
        if (!type || !id || shape.type !== "Point" || label.length < 3 || label.length > 80 || VAGUE.test(label)) continue;
        const [lng, lat] = shape.coordinates as [number, number];
        if (lat < COVERED.south || lat > COVERED.north || lng < COVERED.west || lng > COVERED.east) continue;
        found.set(id, [id, label, type, Number(lat.toFixed(5)), Number(lng.toFixed(5))]);
      }
    }
  }
}
// One place is sometimes drawn twice, as a point and as a building
const rows = [...found.values()].filter(([id, name, type, lat, lng], index, all) => !all.some(([other, otherName, otherType, a, b], at) => at < index && other !== id && otherType === type && otherName.toLowerCase() === name.toLowerCase() && Math.abs(a - lat) < 0.002 && Math.abs(b - lng) < 0.002));
if (rows.length < 2000) throw new Error(`Only ${rows.length} places, so the old list stays.`);
// Someone may have saved a place that has since closed. It keeps its name, but nobody finds it any more.
let before: Row[] = [];
try { before = (JSON.parse(readFileSync(FILE, "utf8")) as { places: Row[] }).places; } catch { /* the first time */ }
const kept = new Set(rows.map(([id]) => id));
const gone = before.filter(([id]) => !kept.has(id)).map(([id, name, type, lat, lng]): Row => [id, name, type, lat, lng, 1]);
const all = [...rows, ...gone].sort(([a], [b]) => (a < b ? -1 : 1));
writeFileSync(FILE, `{"source":"© OpenStreetMap contributors","licence":"https://opendatacommons.org/licenses/odbl/1-0/","made":"${new Date().toISOString().slice(0, 10)}","places":[\n${all.map((each) => JSON.stringify(each)).join(",\n")}\n]}\n`);
console.log(`${rows.length} places, ${gone.length} no longer listed`);
