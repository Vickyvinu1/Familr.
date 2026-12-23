"use client";

import Link from "next/link";
import { attendedPlans, connections } from "@/lib/domain/selectors";
import { useFamilr } from "./familr-provider";
import { Loading } from "./loading";

export function Circles() {
  const { state, actions, meta } = useFamilr();
  if (!meta.ready) return <Loading />;
  const people = connections(state);
  const circle = state.circleIds ? people.filter((person) => state.circleIds!.includes(person.id)) : people;
  const last = attendedPlans(state).find((plan) => state.reconnections[plan.id]?.mutualIds.length);

  if (people.length === 0 || !last) {
    return (
      <div className="page narrow">
        <h1>People you’d like to see again</h1>
        <p className="lede">After you’ve been to something together, you can each say so privately. If you both do, you’ll find each other here.</p>
        <p>There’s no hurry, and going alone is just as good.</p>
        <Link className="button" href="/explore">Find something to join</Link>
      </div>
    );
  }

  return (
    <div className="page narrow">
      <h1>People you’d like to see again</h1>
      <section>
        <h2>Connected</h2>
        <ul className="people">
          {people.map((person) => <li key={person.id}><strong>{person.name}</strong> <span className="muted">{person.note}</span></li>)}
        </ul>
      </section>
      {state.circle === "none" ? (
        <section className="panel panel-butter">
          <h2>Want a small circle for this?</h2>
          <p>It’s a private group for people who met at {last.title}. It keeps you together for the next one. Saying no changes nothing else.</p>
          <div className="actions">
            <button type="button" className="button" onClick={() => actions.run({ type: "answer-circle", join: true }, { success: "You’re in the circle." })}>Join the circle</button>
            <button type="button" className="button button-quiet" onClick={() => actions.run({ type: "answer-circle", join: false }, { success: "No circle, then. Your connections stay." })}>No thanks</button>
          </div>
        </section>
      ) : null}
      {state.circle === "joined" ? (
        <section className="panel panel-sage">
          <h2>Your circle from {last.title}</h2>
          <p>{circle.length ? `You and ${new Intl.ListFormat("en-IN").format(circle.map((person) => person.name))}.` : "Only you so far. The others can still join."}</p>
          <button type="button" className="button button-quiet" onClick={() => actions.run({ type: "answer-circle", join: false }, { success: "You’ve left the circle." })}>Leave the circle</button>
        </section>
      ) : null}
      <section>
        <h2>Do it again</h2>
        <p>The second time is where a routine starts.</p>
        <Link className="button button-outline" href={`/create?repeat=${last.id}`}>Plan another one</Link>
      </section>
    </div>
  );
}
