import type { Metadata } from "next";
import { MyPlaces } from "@/components/my-places";
import { mapsConfig } from "@/lib/maps/config";

export const metadata: Metadata = { title: "Your places" };
export const dynamic = "force-dynamic";
export default function Page() {
  return <MyPlaces maps={mapsConfig()} />;
}
