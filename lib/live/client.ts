import type { SupabaseClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

/** With a database the app is live. Without one it is the demo. */
export const LIVE = Boolean(url && key);

let client: Promise<SupabaseClient> | undefined;

/** Loaded on demand, so the demo never downloads it. */
export function getClient(): Promise<SupabaseClient> {
  client ??= import("@supabase/supabase-js").then(({ createClient }) => createClient(url!, key!));
  return client;
}
