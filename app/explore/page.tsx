import type { Metadata } from "next";
import { Suspense } from "react";
import { Explore } from "@/components/explore";
import { Loading } from "@/components/loading";
import { mapsConfig } from "@/lib/maps/config";

export const metadata: Metadata = { title: "Explore" };

/** Rendered per request so the page knows whether the map is switched on */
export const dynamic = "force-dynamic";
export default function ExplorePage() {
  return <Suspense fallback={<Loading />}><Explore mapOpen={mapsConfig() !== null} /></Suspense>;
}
