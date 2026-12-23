import type { Metadata } from "next";
import { MyPlaces } from "@/components/my-places";

export const metadata: Metadata = { title: "Your places" };
export default function Page() {
  return <MyPlaces />;
}
