import type { Metadata } from "next";
import { Suspense } from "react";
import { Explore } from "@/components/explore";
import { Loading } from "@/components/loading";

export const metadata: Metadata = { title: "Explore" };

export default function ExplorePage() {
  return <Suspense fallback={<Loading />}><Explore /></Suspense>;
}
