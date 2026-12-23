import type { Metadata } from "next";
import { Home } from "@/components/home";
import { mapsConfig } from "@/lib/maps/config";

export const metadata: Metadata = { title: "Home" };
/** Rendered per request so the page knows whether the map is switched on */
export const dynamic = "force-dynamic";
export default function HomePage() {
  return <Home mapOpen={mapsConfig() !== null} />;
}
