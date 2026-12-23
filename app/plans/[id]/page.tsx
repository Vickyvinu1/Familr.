import type { Metadata } from "next";
import { PlanPage } from "@/components/plan-page";
import { initialState } from "@/lib/demo/catalogue";
import { LIVE } from "@/lib/live/client";
import { findOuting, findPlan } from "@/lib/domain/selectors";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  if (LIVE) return { title: "Plan" };
  return { title: (findPlan(initialState(), id) ?? findOuting(initialState(), id))?.title ?? "Plan" };
}

/** AI explanations only know the demo’s plans, so they stay off in the live app.
 * Rendered per request so the page knows whether AI explanations are switched on. */
export const dynamic = "force-dynamic";

export default async function Page({ params }: Props) {
  const { id } = await params;
  return <PlanPage id={id} aiEnabled={!LIVE && Boolean(process.env.ANTHROPIC_API_KEY)} />;
}
