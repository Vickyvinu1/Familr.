import type { Metadata } from "next";
import { Desk } from "@/components/desk";

export const metadata: Metadata = { title: "Safety desk" };
export default function Page() {
  return <Desk />;
}
