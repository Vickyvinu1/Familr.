import type { Metadata } from "next";
import { Buddy } from "@/components/buddy";

export const metadata: Metadata = { title: "City Buddy" };
export default function Page() {
  return <Buddy />;
}
