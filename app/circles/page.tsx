import type { Metadata } from "next";
import { Circles } from "@/components/circles";

export const metadata: Metadata = { title: "Circles" };
export default function CirclesPage() {
  return <Circles />;
}
