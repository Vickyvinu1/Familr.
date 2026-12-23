"use client";

import { useState } from "react";
import { hostName, peopleAt } from "@/lib/domain/selectors";
import { addDays } from "@/lib/domain/time";
import type { Person, Plan } from "@/lib/domain/types";
import { ConfirmButton } from "./confirm-button";
import { useFamilr } from "./familr-provider";
import { SelectField, WordsField } from "./fields";

const DAYS_TO_MARK = 7;

/** Thanks, feedback and attendance. Each stays separate from who you’d meet again. */
export function Afterwards({ plan }: { plan: Plan }) {
  const { state, actions } = useFamilr();
  const { thanked, feedbackGiven, absences, markedAbsent } = state.social;
  const [note, setNote] = useState("");
  const mine = plan.hostId === "you";
  const people = peopleAt(state, plan);
  const toThank = people.filter((person) => !thanked.includes(`${plan.id}/${person.id}`));
  const canMark = mine && addDays(plan.stages.at(-1)!.date, DAYS_TO_MARK) >= state.today;
  return (
    <>
      {absences.includes(plan.id) ? (
        <section className="panel">
          <h2>The host says you didn’t make it</h2>
          <p>If you were there, tell us and it won’t count.</p>
          <button type="button" className="button button-outline" onClick={() => actions.run({ type: "dispute-absence", planId: plan.id }, { success: "Thanks. It no longer counts." })}>I was there</button>
        </section>
      ) : null}
      {toThank.length ? <Thank key={toThank.length} plan={plan} people={toThank} /> : null}
      {mine || !state.people[plan.hostId] ? null : feedbackGiven.includes(plan.id) ? <p className="sent">Your feedback is with the host.</p> : (
        <details className="more">
          <summary>Help {hostName(state, plan)} make it better</summary>
          <form onSubmit={(event) => { event.preventDefault(); actions.run({ type: "feedback", planId: plan.id, body: note }, { success: "Sent, without your name." }); }}>
            <WordsField label="What would have made it better?" value={note} max={400} rows={3} onValue={setNote} hint="Only the host sees this, without your name. In a small group they may still guess." />
            <button className="button button-outline" type="submit">Send feedback</button>
          </form>
        </details>
      )}
      {canMark && people.length ? (
        <details className="more">
          <summary>Did someone not turn up?</summary>
          <ul className="simple-list">
            {people.map((person) => (
              <li key={person.id}>
                {person.name}
                {markedAbsent.includes(`${plan.id}/${person.id}`) ? <span className="muted">Marked as absent</span> : (
                  <ConfirmButton question={`Say that ${person.name} didn’t come? They can tell us if that’s wrong.`} confirmLabel="They didn’t come" keepLabel="Never mind" onConfirm={() => actions.run({ type: "mark-absent", planId: plan.id, personId: person.id }, { success: "Noted." })}>Didn’t come</ConfirmButton>
                )}
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </>
  );
}

function Thank({ plan, people }: { plan: Plan; people: Person[] }) {
  const { actions } = useFamilr();
  const [personId, setPersonId] = useState(people[0]!.id);
  const [body, setBody] = useState("");
  return (
    <details className="more">
      <summary>Thank someone</summary>
      <form onSubmit={(event) => { event.preventDefault(); actions.run({ type: "thank", planId: plan.id, personId, body }, { success: "Your thank-you is on its way." }); }}>
        <SelectField label="Who" value={personId} options={Object.fromEntries(people.map(({ id, name }) => [id, name]))} onChange={setPersonId} />
        <WordsField label="What they did" value={body} max={400} rows={3} onValue={setBody} hint="They’ll see your first name." />
        <button className="button button-outline" type="submit">Send thanks</button>
      </form>
    </details>
  );
}
