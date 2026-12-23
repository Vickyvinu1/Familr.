import type { Metadata } from "next";
import { Talk } from "@/components/talk";
import { aiMode } from "@/lib/ai/openai";
import { LIVE } from "@/lib/live/client";

export const metadata: Metadata = { title: "Conversation" };
export default async function Page({ params }: { params: Promise<{ key: string }> }) {
  return <Talk threadKey={(await params).key} ai={LIVE ? aiMode() : "off"} />;
}
