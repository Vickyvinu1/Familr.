"use client";

import { CheckCircleIcon } from "@phosphor-icons/react/dist/ssr/CheckCircle";
import { HourglassMediumIcon } from "@phosphor-icons/react/dist/ssr/HourglassMedium";
import Link from "next/link";
import { factLine, formatRupees, goodForLine, lookingFor } from "@/lib/domain/fit";
import { hasFoodChoice, foodFit, unknownFood } from "@/lib/domain/food";
import { openDays } from "@/lib/domain/opening";
import { formatRange, formatShortDate } from "@/lib/domain/time";
import type { Cost, Outing, Plan } from "@/lib/domain/types";
import { sceneFor } from "@/lib/scenes";
import { useFamilr } from "./familr-provider";
import { Scene } from "./scene";

export function costText(cost: Cost): string {
  if (cost.kind === "free") return "Free";
  if (cost.kind === "price") return `${formatRupees(cost.amount)} each, set by the creator`;
  return cost.kind === "share" ? `${formatRupees(cost.amount)} each, shared cost` : `About ${formatRupees(cost.amount)}, paid there`;
}

export function placesText(left: number): string {
  if (left === 0) return "Full, waitlist open";
  return left === 1 ? "1 place left" : `${left} places left`;
}

const HOW: Record<Cost["kind"], string> = { free: "", share: "Shared cost", venue: "Paid there", price: "Price set by the creator" };

/** What we don’t know about the food, when someone asked for something particular. Otherwise who it’s good for, in the host’s words. */
function Note({ item }: { item: Plan | Outing }) {
  const { state } = useFamilr();
  const { food } = lookingFor(state);
  const unknown = item.interest === "food" && hasFoodChoice(food) && foodFit(item, food) === "unconfirmed" ? unknownFood(item, food) : "";
  const text = unknown ? `We don’t know ${unknown}. Call to check.` : goodForLine(item);
  return text ? <p className="preview-reason">{text}</p> : null;
}

export function PlanPreview({ plan }: { plan: Plan }) {
  const { state } = useFamilr();
  const [first, ...rest] = plan.stages;
  const status = state.stages[first.id];
  const mine = status === "confirmed" ? { status, text: plan.hostId === "you" ? "You’re hosting" : "You’re going", Icon: CheckCircleIcon } : status === "waitlisted" ? { status, text: "You’re on the waitlist", Icon: HourglassMediumIcon } : null;
  return (
    <li className="preview">
      <Scene className="preview-art" name={sceneFor(plan)} />
      <div className="preview-body">
        {mine ? <p className="going" data-status={mine.status}><mine.Icon size={20} weight="fill" aria-hidden="true" />{mine.text}</p> : null}
        <h3><Link href={`/plans/${plan.id}`}>{plan.title}</Link></h3>
        <p>{formatShortDate(first.date)}, {formatRange(first.start, first.end)}</p>
        <p className="fact-line">{factLine(state, plan)}</p>
        <p className="muted">
          {[HOW[first.cost.kind], rest.length ? `optional ${rest[0]!.title.toLowerCase()} after` : ""].filter(Boolean).join(", ").replace(/^o/, "O")}
          {plan.circleId ? <><br />Only your circle can see this</> : null}
        </p>
        <Note item={plan} />
      </div>
    </li>
  );
}

export function OutingPreview({ outing }: { outing: Outing }) {
  const { state } = useFamilr();
  return (
    <li className="preview">
      <Scene className="preview-art" name={sceneFor(outing)} />
      <div className="preview-body">
        <h3><Link href={`/plans/${outing.id}`}>{outing.title}</Link></h3>
        <p>{openDays(outing)}<br />Best {formatRange(outing.bestFrom, outing.bestTo)}, {outing.minutes}&nbsp;minutes</p>
        <p className="fact-line">{factLine(state, outing)}</p>
        <Note item={outing} />
      </div>
    </li>
  );
}
