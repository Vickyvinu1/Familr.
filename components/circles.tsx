"use client";

import { DotsThreeIcon } from "@phosphor-icons/react/dist/ssr/DotsThree";
import Link from "next/link";
import { useState } from "react";
import { attendedPlans, connections, findPlan, upcomingPlans } from "@/lib/domain/selectors";
import { openThreads } from "@/lib/domain/social";
import type { Circle } from "@/lib/domain/social-types";
import { addDays, formatShortDate } from "@/lib/domain/time";
import type { Person, State } from "@/lib/domain/types";
import { AiTag } from "./ai-tag";
import { Avatar, Avatars } from "./avatar";
import { ConfirmButton } from "./confirm-button";
import { useFamilr } from "./familr-provider";
import { CheckGroup, TextField } from "./fields";
import { Invitations } from "./invitations";
import { Loading } from "./loading";
import { Block, Report } from "./safety";
import { PageHead } from "./scene";

const list = new Intl.ListFormat("en-IN");

/** People met at more than one plan, who aren’t in a circle with you yet */
function familiarFaces(state: State): Person[] {
  const together = new Set(state.social.circles.flatMap((circle) => circle.members.map(({ id }) => id)));
  return connections(state).filter((person) =>
    !together.has(person.id) && attendedPlans(state).filter((plan) => plan.hostId === person.id || plan.attendeeIds.includes(person.id)).length > 1);
}

export function Circles() {
  const { state, actions, meta } = useFamilr();
  if (!meta.ready) return <Loading />;
  const people = connections(state);
  const { circles, circlesDeclined, unread } = state.social;
  const threads = openThreads(state).filter(({ key }) => !people.some(({ id }) => key === `direct-${id}`));
  const invitations = circles.filter(({ status }) => status === "invited");
  const joined = circles.filter(({ status }) => status === "joined");
  const past = attendedPlans(state);
  const last = past.find((plan) => state.reconnections[plan.id]?.mutualIds.length);
  const suggested = past.find((plan) => state.reconnections[plan.id]?.mutualIds.some((id) => people.some((person) => person.id === id))
    && !circles.some(({ planId }) => planId === plan.id) && !circlesDeclined.includes(plan.id));

  return (
    <div className="page narrow">
      <PageHead scene="circles" title="People you’d like to see again">{people.length ? <p className="lede">You’ve each said you’d meet again. Nobody else sees this.</p> : null}</PageHead>
      <Invitations />

      {people.length === 0 && circles.length === 0 ? (
        <section>
          <p className="lede">After you’ve been to something together, you can each say so privately. If you both do, you’ll find each other here.</p>
          <p>There’s no hurry, and going alone is just as good.</p>
          <Link className="button" href="/explore">Find something to join</Link>
        </section>
      ) : null}

      {invitations.map((circle) => (
        <section key={circle.id} className="panel panel-butter">
          <h2>You’re invited to {circle.name}</h2>
          <p>It’s a private circle{circle.members.length ? ` with ${list.format(circle.members.map(({ name }) => name))}` : ""}. Saying no changes nothing else.</p>
          <div className="actions">
            <button type="button" className="button" onClick={() => actions.run({ type: "answer-invite", circleId: circle.id, join: true }, { success: "You’re in the circle." })}>Join</button>
            <button type="button" className="button button-quiet" onClick={() => actions.run({ type: "answer-invite", circleId: circle.id, join: false }, { success: "No problem. Nobody is told." })}>No thanks</button>
          </div>
        </section>
      ))}

      {suggested ? (
        <section className="panel panel-butter">
          <h2>Want a small circle for this?</h2>
          <p>It’s a private group for people who met at {suggested.title}. It keeps you together for the next one. Saying no changes nothing else.</p>
          <div className="actions">
            <button type="button" className="button" onClick={() => actions.run({ type: "answer-circle", planId: suggested.id, join: true }, { success: "You’re in the circle." })}>Join the circle</button>
            <button type="button" className="button button-quiet" onClick={() => actions.run({ type: "answer-circle", planId: suggested.id, join: false }, { success: "No circle, then. Your connections stay." })}>No thanks</button>
          </div>
        </section>
      ) : null}

      {joined.length ? <div className="circle-panels">{joined.map((circle) => <CirclePanel key={circle.id} circle={circle} />)}</div> : null}

      {threads.length ? (
        <section>
          <h2>Conversations</h2>
          <ul className="simple-list">
            {threads.map(({ key, title, about }) => (
              <li key={key}>
                <Link href={`/talk/${key}`}>{title}</Link>
                {unread[key] ? <span className="count">{unread[key]} new</span> : null}
                <span className="muted">{about}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {people.length ? (
        <section>
          <h2>Connected</h2>
          <ul className="people-grid">
            {people.map((person) => (
              <li key={person.id}>
                <Avatar name={person.name} id={person.id} />
                <div>
                  <h3>{person.name}{state.practice ? <> <AiTag /></> : null}</h3>
                  {person.note ? <p className="muted">{person.note}</p> : null}
                  <Link href={`/talk/direct-${person.id}`} aria-label={`Message ${person.name}`}>Message</Link>
                  {unread[`direct-${person.id}`] ? <span className="count">{unread[`direct-${person.id}`]} new</span> : null}
                </div>
                <details className="more">
                  <summary aria-label={`Report or block ${person.name}`}><DotsThreeIcon size={24} weight="bold" aria-hidden="true" /></summary>
                  <div className="more-body"><Report kind="person" id={person.id} label={`Report ${person.name}`} /><Block id={person.id} name={person.name} /></div>
                </details>
              </li>
            ))}
          </ul>
          <Link className="text-link" href="/ask?help=people">Who could I catch up with?</Link>
        </section>
      ) : null}
      {people.length ? <StartCircle people={people} familiar={familiarFaces(state)} /> : null}
      {last ? (
        <section>
          <h2>Do it again</h2>
          <p>The second time is where a routine starts.</p>
          <Link className="button button-outline" href={`/create?repeat=${last.id}`}>Plan another one</Link>
        </section>
      ) : null}
    </div>
  );
}

function CirclePanel({ circle }: { circle: Circle }) {
  const { state, actions } = useFamilr();
  const here = circle.members.filter(({ status }) => status === "joined");
  const waiting = circle.members.filter(({ status }) => status === "invited");
  const plans = upcomingPlans(state).filter((plan) => plan.circleId === circle.id);
  const met = circle.planId ? findPlan(state, circle.planId) : undefined;
  const running = circle.challengeOn && addDays(circle.challengeOn, 30) >= state.today;
  const together = running ? attendedPlans(state).filter((plan) => plan.stages[0].date >= circle.challengeOn! && plan.circleId === circle.id).length : 0;
  return (
    <section className="panel panel-sage circle-panel">
      <span className="circle-door" aria-hidden="true"><Avatars people={here} max={4} /></span>
      <h2>{circle.planId && (!met || met.title === circle.name) ? `Your circle from ${circle.name}` : circle.name}</h2>
      {met && met.title !== circle.name ? <p className="muted">You met at {met.title}.</p> : null}
      <p>{here.length ? `You and ${list.format(here.map(({ name }) => name))}.` : "Only you so far."}{waiting.length ? ` Waiting for ${list.format(waiting.map(({ name }) => name))} to answer.` : here.length ? "" : " The others can still join."}</p>
      {plans.map((plan) => <p key={plan.id}>Next: <Link href={`/plans/${plan.id}`}>{plan.title}</Link>, {formatShortDate(plan.stages[0].date)}</p>)}
      {running ? <p>{together >= 2 ? "You’ve met twice this month. Challenge done." : `Meet twice in 30 days: ${together} so far.`}</p> : null}
      <div className="actions">
        <Link className="button" href={`/talk/circle-${circle.id}`}>Open the conversation</Link>
        <Link className="button button-outline" href={`/create?circle=${circle.id}`}>Plan something for this circle</Link>
        {running ? null : <button type="button" className="button button-quiet" onClick={() => actions.run({ type: "circle-challenge", circleId: circle.id }, { success: "Started. Everyone in the circle sees it." })}>Try meeting twice this month</button>}
      </div>
      <ConfirmButton
        question="Leave this circle? Your connections stay." confirmLabel="Leave the circle" keepLabel="Stay"
        onConfirm={() => actions.run({ type: "answer-invite", circleId: circle.id, join: false }, { success: "You’ve left the circle." })}
      >
        Leave this circle
      </ConfirmButton>
    </section>
  );
}

function StartCircle({ people, familiar }: { people: Person[]; familiar: Person[] }) {
  const { actions } = useFamilr();
  const [name, setName] = useState("");
  const [chosen, setChosen] = useState<string[]>([]);
  return (
    <section>
      <h2>Start a circle</h2>
      <p>{familiar.length ? `You keep running into ${list.format(familiar.map((person) => person.name))}. A circle makes the next time easier to arrange.` : "Bring together people you’re connected with. Each person decides for themselves."}</p>
      <details className="more">
        <summary>Choose people</summary>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            actions.run({ type: "start-circle", name, personIds: chosen }, { success: "Invitations sent.", onDone: () => { setName(""); setChosen([]); } });
          }}
        >
          <TextField label="Name of the circle" path="circle-name" value={name} maxLength={60} placeholder="Sunday breakfast people…" onValue={setName} />
          <CheckGroup label="Who to invite" options={Object.fromEntries(people.map((person) => [person.id, person.name]))} value={chosen} onChange={setChosen} />
          <button className="button" type="submit">Send invitations</button>
        </form>
      </details>
    </section>
  );
}
