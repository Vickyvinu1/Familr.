"use client";

import Link from "next/link";
import { useState } from "react";
import { repeatHref } from "@/lib/domain/repeat";
import { peopleAt } from "@/lib/domain/selectors";
import type { Person, Plan } from "@/lib/domain/types";
import { AiTag } from "./ai-tag";
import { useFamilr } from "./familr-provider";
import { Block, Report } from "./safety";

const list = new Intl.ListFormat("en-IN");

export function Reconnect({ plan }: { plan: Plan }) {
  const { state, actions } = useFamilr();
  const [chosen, setChosen] = useState<string[]>([]);
  const answer = state.reconnections[plan.id];
  const people = peopleAt(state, plan);
  const next = repeatHref(state, plan);
  const again = (
    <>
      <Link className="button button-outline" href={`/create?repeat=${plan.id}`}>Plan another one</Link>
      {next.startsWith("/plans/") ? <Link className="button button-quiet" href={next}>See the next one</Link> : null}
    </>
  );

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
        <Concern people={people} />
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
              <span>{person.name} <span className="muted">{person.note}</span>{state.practice ? <> <AiTag /></> : null}</span>
            </label>
          ))}
        </fieldset>
        <div className="actions">
          <button className="button" type="submit">Send privately</button>
          <button className="button button-quiet" type="button" onClick={() => actions.run({ type: "skip-reconnect", planId: plan.id })}>Skip</button>
        </div>
      </form>
      <Concern people={people} />
    </section>
  );
}

/** Goes to the safety team, never to the people or the host */
function Concern({ people }: { people: Person[] }) {
  return (
    <details className="concern">
      <summary>Something didn’t feel right?</summary>
      <div className="more-body">
        <p>This is separate from everything above, and nobody here is told.</p>
        {people.map((person) => (
          <div key={person.id} className="links">
            <Report kind="person" id={person.id} label={`Report ${person.name}`} />
            <Block id={person.id} name={person.name} />
          </div>
        ))}
      </div>
    </details>
  );
}
