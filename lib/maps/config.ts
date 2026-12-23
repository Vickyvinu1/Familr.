export type MapsConfig = { key: string; mapId: string };

/**
 * Read on the server for each request, and only handed to pages that use the map. Anyone who opens the map can see the key,
 * as with every web map. What protects it is its limits at Google: our addresses only, two services, and a daily number of requests.
 * The key alone doesn’t open the map, because Google’s free demo key is for testing and mustn’t reach real visitors.
 */
export function mapsConfig(env: Record<string, string | undefined> = process.env): MapsConfig | null {
  const key = env.GOOGLE_MAPS_KEY?.trim();
  return key && env.GOOGLE_MAPS_OPEN === "on" ? { key, mapId: env.GOOGLE_MAP_ID?.trim() || "DEMO_MAP_ID" } : null;
}
