import type { Metadata } from "next";
import { Suspense } from "react";
import { Loading } from "@/components/loading";
import { Nearby } from "@/components/nearby";
import { mapsConfig } from "@/lib/maps/config";

export const metadata: Metadata = { title: "Nearby" };
/** Rendered per request so the page knows whether the map is switched on */
export const dynamic = "force-dynamic";
export default function Page() {
  return <Suspense fallback={<Loading />}><Nearby maps={mapsConfig()} /></Suspense>;
}
