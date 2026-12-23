import type { Metadata } from "next";
import { Suspense } from "react";
import { Loading } from "@/components/loading";
import { Nearby } from "@/components/nearby";

export const metadata: Metadata = { title: "Nearby" };
export default function Page() {
  return <Suspense fallback={<Loading />}><Nearby /></Suspense>;
}
