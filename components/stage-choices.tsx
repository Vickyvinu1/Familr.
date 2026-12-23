"use client";

import Link from "next/link";
import { useState } from "react";
import { VENUE_STATUS } from "@/lib/domain/details";
import { formatRupees, lookingFor, runningTotal } from "@/lib/domain/fit";
import { seatsLeft, stageIsPast } from "@/lib/domain/selectors";
import { formatRange, formatShortDate, minutesBetween } from "@/lib/domain/time";
import type { Plan, Seen, Stage } from "@/lib/domain/types";
import { exploreHref } from "@/lib/preferences";
import { ConfirmButton } from "./confirm-button";
import { useFamilr } from "./familr-provider";
import { costText, placesText } from "./previews";
import { formatMoment } from "./when";

const joinWords = (words: string[]) => new Intl.ListFormat("en-IN").format(words);

function paymentText(stages: Stage[], live: boolean): string {
  const shares = stages.flatMap(({ cost }) => (cost.kind === "share" ? cost.amount : []));
  const price = stages.flatMap(({ cost }) => (cost.kind === "price" ? cost.amount : []));
  const venue = stages.flatMap(({ cost }) => (cost.kind === "venue" ? cost.amount : []));
  const sum = (amounts: number[]) => formatRupees(amounts.reduce((total, amount) => total + amount, 0));
  const parts = [
    shares.length ? `${sum(shares)} is your share of the ${stages.every(({ title }) => /badminton/i.test(title)) ? "court" : "cost"}` : "",
    price.length ? `${sum(price)} goes to the creator` : "",
    venue.length ? `about ${sum(venue)} is paid at the venue` : "",
  ].filter(Boolean);
  if (parts.length === 0) return "There’s nothing to pay.";
  const text = parts.join(", and ");
  return `${text.charAt(0).toUpperCase()}${text.slice(1)}. ${live ? "Nothing is charged here." : "This prototype never takes a payment."}`;
}

/** The time and cost someone is saying yes to */
const seenIn = (stages: Stage[]): Seen[] => stages.map(({ id, date, start, cost }) => ({ stageId: id, date, start, cost }));

/** What the chosen parts come to, and an honest word if that’s more than they meant to spend */
function Total({ stages }: { stages: Stage[] }) {
  const { state } = useFamilr();
  const { text, warning } = runningTotal(stages, lookingFor(state));
  return (
    <div className="total" aria-live="polite">
      <p><strong>{stages.length > 1 ? `Together that’s ${text}.` : `That’s ${text}.`}</strong></p>
      {warning ? <p className="over-budget">{warning}</p> : null}
    </div>
  );
}

export function StageChoices({ plan }: { plan: Plan }) {
  const { state, actions, meta } = useFamilr();
  const [chosen, setChosen] = useState<string[]>([]);
  const open = plan.stages.filter(
    (stage) => !stageIsPast(state, stage) && !["confirmed", "waitlisted", "offered"].includes(state.stages[stage.id] ?? "") && seatsLeft(state, stage) > 0,
  );
  const picked = open.filter((stage) => open.length === 1 && plan.stages.length === 1 ? true : chosen.includes(stage.id));
  const free = plan.format === "paid" && Boolean(plan.freePlaces) && !plan.stages.some((stage) => state.social.freeStages.includes(stage.id));
  const names = joinWords(picked.map((stage) => stage.title.toLowerCase()));

  return (
    <section className="panel stages" aria-labelledby="stages-title">
      <h2 id="stages-title">{plan.stages.length > 1 ? "Join one part, or both" : "Join in"}</h2>
      <ul>
        {plan.stages.map((stage) => (
          <StageRow key={stage.id} stage={stage} plan={plan}>
            {open.includes(stage) && plan.stages.length > 1 ? (
              <label className="check">
                <input
                  type="checkbox"
                  checked={chosen.includes(stage.id)}
                  onChange={(event) =>
                    setChosen((current) => (event.target.checked ? [...current, stage.id] : current.filter((id) => id !== stage.id)))
                  }
                />
                <span>Add {stage.title.toLowerCase()}</span>
              </label>
            ) : null}
          </StageRow>
        ))}
      </ul>
      {open.length ? (
        <div className="join">
          {free ? <p>{plan.freePlaces === 1 ? "1 place is" : `${plan.freePlaces} places are`} free, for anyone the price would keep away. Nobody is told who took one.</p> : null}
          {picked.length ? <><Total stages={picked} /><p>{paymentText(picked, meta.live)}</p></> : <p>Choose the part you’d like.</p>}
          <button
            type="button"
            className="button"
            aria-disabled={picked.length === 0}
            onClick={() => {
              if (picked.length === 0) return actions.notify("Choose at least one part to join.", "error");
              actions.run(
                { type: "confirm", stageIds: picked.map((stage) => stage.id), seen: seenIn(picked) },
                { success: `You’re confirmed for ${names}.`, onDone: () => setChosen([]) },
              );
            }}
          >
            {picked.length ? `Join ${names}` : "Join"}
          </button>
          {free ? (
            <button
              type="button"
              className="button button-outline"
              onClick={() => actions.run({ type: "confirm", stageIds: open.map((stage) => stage.id), free: true, seen: seenIn(open) }, { success: `You have a free place for ${joinWords(open.map((stage) => stage.title.toLowerCase()))}.` })}
            >
              Take a free place
            </button>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}

function StageRow({ stage, plan, children }: { stage: Stage; plan: Plan; children: React.ReactNode }) {
  const { state } = useFamilr();
  const status = state.stages[stage.id];
  return (
    <li className="stage">
      <h3>{stage.title}</h3>
      <p>{formatShortDate(stage.date)}, {formatRange(stage.start, stage.end)} ({minutesBetween(stage.start, stage.end)}&nbsp;minutes)<br />{stage.venue}</p>
      <p className="muted">{stage.venueStatus ? `${VENUE_STATUS[stage.venueStatus]}` : "The host hasn’t said if the venue is booked"}<br />{costText(stage.cost)}<br />Up to {stage.capacity} people{status === "confirmed" ? "" : <><br />{placesText(seatsLeft(state, stage))}</>}</p>
      <StageStatus stage={stage} plan={plan} />
      {children}
    </li>
  );
}

function StageStatus({ stage, plan }: { stage: Stage; plan: Plan }) {
  const { state, actions, meta } = useFamilr();
  const offerEnds = state.offerEnds[stage.id];
  const name = stage.title.toLowerCase();
  if (stageIsPast(state, stage)) return <p>{state.stages[stage.id] === "attended" ? "You went." : "This part is over."}</p>;
  switch (state.stages[stage.id]) {
    case "confirmed":
      // Hosts cancel the whole plan instead of slipping out of it
      if (plan.hostId === "you") return <p className="status status-good">You’re hosting, so you have a place.</p>;
      return (
        <>
          <p className="status status-good">{state.social.freeStages.includes(stage.id) ? "Your free place is confirmed." : "Your place is confirmed."}</p>
          <ConfirmButton
            question={`Give up your place in ${name}?`}
            confirmLabel="Give it up"
            keepLabel="Keep my place"
            onConfirm={() => actions.run({ type: "cancel-place", stageId: stage.id }, { success: `You’re no longer going to ${name}.` })}
          >
            I can’t make it
          </ConfirmButton>
        </>
      );
    case "waitlisted":
      return (
        <>
          <p className="status">You’re on the waitlist. Your place isn’t confirmed yet.</p>
          <button type="button" className="button button-quiet" onClick={() => actions.run({ type: "leave-waitlist", stageId: stage.id }, { success: "You’ve left the waitlist." })}>
            Leave waitlist
          </button>
        </>
      );
    case "offered":
      return (
        <>
          <p className="status status-offer">A place has opened. It’s yours if you confirm{offerEnds ? ` by ${formatMoment(offerEnds)}` : ""}.</p>
          <p>{paymentText([stage], meta.live)}</p>
          <div className="actions">
            <button type="button" className="button" onClick={() => actions.run({ type: "confirm", stageIds: [stage.id], seen: seenIn([stage]) }, { success: `You’re confirmed for ${name}.` })}>
              Confirm my place
            </button>
            <button type="button" className="button button-quiet" onClick={() => actions.run({ type: "leave-waitlist", stageId: stage.id }, { success: "No problem. The place goes to someone else." })}>
              Let it go
            </button>
          </div>
        </>
      );
    default:
      return seatsLeft(state, stage) === 0 ? (
        <>
          <p>Joining the waitlist doesn’t reserve a place. If one opens, you choose whether to take it.</p>
          <div className="actions">
            <button type="button" className="button" onClick={() => actions.run({ type: "join-waitlist", stageId: stage.id }, { success: "You’re on the waitlist." })}>
              Join waitlist
            </button>
            <Link className="button button-quiet" href={exploreHref({ ...lookingFor(state), interests: [plan.interest] })}>See other times</Link>
          </div>
        </>
      ) : null;
  }
}
