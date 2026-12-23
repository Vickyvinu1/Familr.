"use client";

import { CheckCircleIcon } from "@phosphor-icons/react/dist/ssr/CheckCircle";
import { HourglassMediumIcon } from "@phosphor-icons/react/dist/ssr/HourglassMedium";
import Link from "next/link";
import { explainFit, formatRupees, goodForLine, lookingFor } from "@/lib/domain/fit";
import { hasFoodChoice, foodFit, unknownFood } from "@/lib/domain/food";
import { openDays } from "@/lib/domain/opening";
import { seatsLeft } from "@/lib/domain/selectors";
import { formatRange, formatShortDate } from "@/lib/domain/time";
import { LOCALITIES, type Cost, type Outing, type Plan } from "@/lib/domain/types";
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

/** What we don’t know about the food, when someone asked for something particular. Otherwise why it could suit them, or who it’s good for in the host’s words. */
function Note({ item }: { item: Plan | Outing }) {
  const { state } = useFamilr();
  const looking = lookingFor(state);
  const { food } = looking;
  const unknown = item.interest === "food" && hasFoodChoice(food) && foodFit(item, food) === "unconfirmed" ? unknownFood(item, food) : "";
  const text = unknown ? `We don’t know ${unknown}. Call to check.` : (explainFit(state, looking, item).suits[0] ?? goodForLine(item));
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
        <p>{formatShortDate(first.date)}, {formatRange(first.start, first.end)}<br />{LOCALITIES[plan.locality]}</p>
        <p className="muted">
          {plan.format === "paid" ? "Paid experience, " : ""}{costText(first.cost)}<br />{plan.circleId ? <>Only your circle can see this<br /></> : null}
          {mine ? null : placesText(seatsLeft(state, first))}
          {rest.length ? `${mine ? "" : ", "}optional ${rest[0]!.title.toLowerCase()} after` : ""}
        </p>
        <Note item={plan} />
      </div>
    </li>
  );
}

export function OutingPreview({ outing }: { outing: Outing }) {
  return (
    <li className="preview">
      <Scene className="preview-art" name={sceneFor(outing)} />
      <div className="preview-body">
        <h3><Link href={`/plans/${outing.id}`}>{outing.title}</Link></h3>
        <p>{openDays(outing)}, best {formatRange(outing.bestFrom, outing.bestTo)}<br />{LOCALITIES[outing.locality]}</p>
        <p className="muted">{costText(outing.cost)}<br />On your own, {outing.minutes}&nbsp;minutes</p>
        <Note item={outing} />
      </div>
    </li>
  );
}
