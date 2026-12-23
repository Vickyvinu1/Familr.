import type { Metadata } from "next";
import { Suspense } from "react";
import { Create } from "@/components/create";
import { Loading } from "@/components/loading";

export const metadata: Metadata = { title: "Create a plan" };
export default function CreatePage() {
  return <Suspense fallback={<Loading />}><Create /></Suspense>;
}
