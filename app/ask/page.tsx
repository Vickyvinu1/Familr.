import type { Metadata } from "next";
import { Companion } from "@/components/companion";
import { geminiMode } from "@/lib/ai/gemini";
import { LIVE } from "@/lib/live/client";

const ASKED = ["day", "again", "people", "start", "change"] as const;

export const metadata: Metadata = { title: "Ask for a suggestion" };
/** Rendered per request so the page knows whether AI is switched on. Only members of the live app can use it. */
export const dynamic = "force-dynamic";
export default async function Page({ searchParams }: { searchParams: Promise<{ help?: string | string[] }> }) {
  const { help } = await searchParams;
  const start = ASKED.find((kind) => kind === help) ?? null;
  return <Companion key={start} ai={LIVE ? geminiMode() : "off"} start={start} />;
}
