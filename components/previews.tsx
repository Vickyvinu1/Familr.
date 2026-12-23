"use client";

import Link from "next/link";
import { explainFit, formatRupees } from "@/lib/domain/fit";
import { seatsLeft } from "@/lib/domain/selectors";
import { formatRange, formatShortDate } from "@/lib/domain/time";
import { LOCALITIES, type Cost, type Outing, type Plan } from "@/lib/domain/types";
import { Doorway } from "./doorway";
import { useFamilr } from "./familr-provider";

export function costText(cost: Cost): string {
  if (cost.kind === "free") return "Free";
  if (cost.kind === "price") return `${formatRupees(cost.amount)} each, set by the creator`;
  return cost.kind === "share" ? `${formatRupees(cost.amount)} each, shared cost` : `About ${formatRupees(cost.amount)}, paid there`;
}

export function placesText(left: number): string {
  if (left === 0) return "Full, waitlist open";
  return left === 1 ? "1 place left" : `${left} places left`;
}

function Reason({ item }: { item: Plan | Outing }) {
  const { state } = useFamilr();
  const { suits } = explainFit(state, state.preferences, item);
  return <p className="preview-reason">{suits[0] ?? `Good for: ${item.goodFor.charAt(0).toLowerCase()}${item.goodFor.slice(1)}.`}</p>;
}

export function PlanPreview({ plan }: { plan: Plan }) {
  const { state } = useFamilr();
  const [first, ...rest] = plan.stages;
  const status = state.stages[first.id];
  return (
    <li className="preview">
      <Doorway className="preview-art" scene={plan.interest} time={first.start} />
      <div className="preview-body">
        <h3><Link href={`/plans/${plan.id}`}>{plan.title}</Link></h3>
        <p>{formatShortDate(first.date)}, {formatRange(first.start, first.end)}<br />{LOCALITIES[plan.locality]}</p>
        <p className="muted">
          {plan.format === "paid" ? "Paid experience, " : ""}{costText(first.cost)}<br />{plan.circleId ? <>Only your circle can see this<br /></> : null}
          {status === "confirmed" ? "You’re going" : status === "waitlisted" ? "You’re on the waitlist" : placesText(seatsLeft(state, first))}
          {rest.length ? `, optional ${rest[0]!.title.toLowerCase()} after` : ""}
        </p>
        <Reason item={plan} />
      </div>
    </li>
  );
}

export function OutingPreview({ outing }: { outing: Outing }) {
  return (
    <li className="preview">
      <Doorway className="preview-art" scene={outing.scene ?? outing.interest} time={outing.bestFrom} />
      <div className="preview-body">
        <h3><Link href={`/plans/${outing.id}`}>{outing.title}</Link></h3>
        <p>Any day, best {formatRange(outing.bestFrom, outing.bestTo)}<br />{LOCALITIES[outing.locality]}</p>
        <p className="muted">{costText(outing.cost)}<br />On your own, {outing.minutes}&nbsp;minutes</p>
        <Reason item={outing} />
      </div>
    </li>
  );
}
