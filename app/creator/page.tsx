import type { Metadata } from "next";
import { Creator } from "@/components/creator";

export const metadata: Metadata = { title: "Become a creator" };
export default function Page() {
  return <Creator />;
}
