import type { Metadata } from "next";
import { Communities } from "@/components/communities";

export const metadata: Metadata = { title: "Community" };
export default function Page() {
  return <Communities />;
}
