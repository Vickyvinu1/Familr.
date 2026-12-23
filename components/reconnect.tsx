"use client";

import Link from "next/link";
import { useState } from "react";
import { peopleAt } from "@/lib/domain/selectors";
import type { Plan } from "@/lib/domain/types";
import { useFamilr } from "./familr-provider";

const list = new Intl.ListFormat("en-IN");

export function Reconnect({ plan }: { plan: Plan }) {
  const { state, actions } = useFamilr();
  const [chosen, setChosen] = useState<string[]>([]);
  const answer = state.reconnections[plan.id];
  const people = peopleAt(state, plan);
  const again = <Link className="button button-outline" href={`/create?repeat=${plan.id}`}>Plan another one</Link>;

  if (people.length === 0) return <section className="panel"><h2>You did this one</h2>{again}</section>;

  if (answer) {
    const names = answer.mutualIds.flatMap((id) => state.people[id]?.name ?? []);
    return (
      <section className="panel panel-sage" aria-live="polite">
        <h2>{names.length ? `You and ${list.format(names)} both said yes` : answer.skipped ? "Skipped, and nobody was told" : "Thanks, that’s noted"}</h2>
        <p>
          {names.length
            ? "You’re connected now, so you can make plans together."
            : answer.skipped
              ? "You can still join or plan anything you like."
              : "We only tell you when both people say yes. Your choices stay private."}
        </p>
        <div className="actions">
          {names.length ? <Link className="button" href="/circles">See your connections</Link> : null}
          {again}
        </div>
        <Concern />
      </section>
    );
  }

  return (
    <section className="panel">
      <form
        className="stack"
        onSubmit={(event) => {
          event.preventDefault();
          actions.run({ type: "reconnect", planId: plan.id, personIds: chosen });
        }}
      >
        <fieldset>
          <legend><h2>Who would you enjoy meeting again?</h2></legend>
          <p>This is private. People find out only if they chose you too.</p>
          {people.map((person) => (
            <label key={person.id} className="check">
              <input
                type="checkbox"
                checked={chosen.includes(person.id)}
                onChange={(event) => setChosen((current) => (event.target.checked ? [...current, person.id] : current.filter((id) => id !== person.id)))}
              />
              <span>{person.name} <span className="muted">{person.note}</span></span>
            </label>
          ))}
        </fieldset>
        <div className="actions">
          <button className="button" type="submit">Send privately</button>
          <button className="button button-quiet" type="button" onClick={() => actions.run({ type: "skip-reconnect", planId: plan.id })}>Skip</button>
        </div>
      </form>
      <Concern />
    </section>
  );
}

function Concern() {
  const { meta } = useFamilr();
  return (
    <details className="concern">
      <summary>Something didn’t feel right?</summary>
      <p>{meta.live ? "Reporting inside familr isn’t ready yet. If you’re in danger, call 112." : "In the live product this opens a confidential report to the safety team, separate from everything above. This prototype can’t send reports."}</p>
    </details>
  );
}
