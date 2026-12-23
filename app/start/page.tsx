import type { Metadata } from "next";
import { Start } from "@/components/start";
import { aiMode } from "@/lib/ai/openai";
import { LIVE } from "@/lib/live/client";

export const metadata: Metadata = { title: "How familr works" };
/** Rendered per request so the page knows whether AI is switched on. */
export const dynamic = "force-dynamic";
export default function Page() {
  return <Start ai={LIVE ? aiMode() : "off"} />;
}
