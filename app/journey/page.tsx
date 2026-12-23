import type { Metadata } from "next";
import { Journey } from "@/components/journey";

export const metadata: Metadata = { title: "My Journey" };
export default function Page() {
  return <Journey />;
}
