import type { Metadata } from "next";
import { Talk } from "@/components/talk";

export const metadata: Metadata = { title: "Conversation" };
export default async function Page({ params }: { params: Promise<{ key: string }> }) {
  return <Talk threadKey={(await params).key} />;
}
