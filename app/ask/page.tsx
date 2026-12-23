import type { Metadata } from "next";
import { Companion } from "@/components/companion";
import { geminiMode } from "@/lib/ai/gemini";
import { LIVE } from "@/lib/live/client";
import { mapsConfig } from "@/lib/maps/config";

export const metadata: Metadata = { title: "Ask for a suggestion" };
/** Rendered per request so the page knows whether AI is switched on. Only members of the live app can use it. */
export const dynamic = "force-dynamic";
export default function Page() {
  return <Companion ai={LIVE ? geminiMode() : "off"} mapOpen={mapsConfig() !== null} />;
}
