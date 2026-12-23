"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { directKey, openInvitations } from "@/lib/domain/practice";
import { shortCost } from "@/lib/domain/fit";
import { findPlan, seatsLeft } from "@/lib/domain/selectors";
import { formatRange, formatShortDate } from "@/lib/domain/time";
import { LOCALITIES } from "@/lib/domain/types";
import { AiTag } from "./ai-tag";
import { Avatar } from "./avatar";
import { useFamilr } from "./familr-provider";

/** What AI members have sent. Saying yes to a plan books nothing: the plan’s own page does that. */
export function Invitations() {
  const { state, actions } = useFamilr();
  const router = useRouter();
  const open = openInvitations(state);
  if (!state.practice || !open.length) return null;
  return (
    <section className="invitations">
      <h2>Waiting for your answer</h2>
      <p>Everyone here is an AI member, so you can try either answer. On familr itself, only people you’ve met or share a plan with can write to you.</p>
      <ul className="cards">
        {open.map(({ id, kind, personId, planId, note }) => {
          const person = state.people[personId]!;
          const plan = planId ? findPlan(state, planId) : undefined;
          const stage = plan?.stages[0];
          return (
            <li key={id}>
              <div className="byline byline-ai"><Avatar name={person.name} id={person.id} /><div><h3>{kind === "hello" ? `${person.name} would like to say hello` : `${person.name} is inviting you along`}</h3><p className="muted">{person.note} <AiTag /></p></div></div>
              <p>{note}</p>
              {plan && stage ? <p><Link href={`/plans/${plan.id}`}>{plan.title}</Link><br /><span className="muted">{formatShortDate(stage.date)}, {formatRange(stage.start, stage.end)}, {LOCALITIES[plan.locality]}, {shortCost(stage.cost).toLowerCase()}{seatsLeft(state, stage) ? "" : ", full with a waitlist"}</span></p> : null}
              <div className="actions">
                <button type="button" className="button" aria-label={`${plan ? "Yes, show me the plan" : "Say hello back"}: ${person.name}`} onClick={() => actions.run({ type: "answer-member", id, accept: true }, { success: plan ? `${person.name} knows you’re interested. Confirm here to take a place.` : undefined, onDone: () => router.push(plan ? `/plans/${plan.id}` : `/talk/${directKey(personId)}`) })}>{plan ? "Yes, show me the plan" : "Say hello back"}</button>
                <button type="button" className="button button-quiet" aria-label={`Not this time: ${person.name}`} onClick={() => actions.run({ type: "answer-member", id, accept: false }, { success: "No problem. You don’t have to say why." })}>Not this time</button>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
