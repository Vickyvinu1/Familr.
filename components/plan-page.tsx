"use client";

import Link from "next/link";
import { Fragment, useEffect, useState } from "react";
import type { GeminiMode } from "@/lib/ai/gemini";
import { levelText, LEVELS } from "@/lib/domain/details";
import { DIETS, foodFacts, tagsOf, type Diet } from "@/lib/domain/food";
import { CHECK_HOURS, dayStatus, dayText, nextOpenDay, openDays } from "@/lib/domain/opening";
import { attended, findOuting, findPlan, hostName, isPast, peopleAt } from "@/lib/domain/selectors";
import { openThreads } from "@/lib/domain/social";
import { addDays, formatDate, formatRange, formatShortDate } from "@/lib/domain/time";
import { goodForLine } from "@/lib/domain/fit";
import { LOCALITIES, type Outing, type Plan } from "@/lib/domain/types";
import { sceneFor } from "@/lib/scenes";
import { Avatar } from "./avatar";
import { ConfirmButton } from "./confirm-button";
import { useFamilr } from "./familr-provider";
import { TextField } from "./fields";
import { FitNotes } from "./fit-notes";
import { Loading } from "./loading";
import { costText } from "./previews";
import { Afterwards } from "./afterwards";
import { Reconnect } from "./reconnect";
import { Report } from "./safety";
import { Scene } from "./scene";
import { SaveButton } from "./save-button";
import { StageChoices } from "./stage-choices";

export function PlanPage({ id, aiEnabled, ai }: { id: string; aiEnabled: boolean; ai: GeminiMode }) {
  const { state, actions, meta } = useFamilr();
  const plan = findPlan(state, id);
  const outing = findOuting(state, id);
  const interest = (plan ?? outing)?.interest;
  const { track } = actions;
  useEffect(() => {
    if (meta.ready && interest) track("detail_viewed", { surface: "plan", category: interest, plan: id });
  }, [id, interest, meta.ready, track]);
  if (plan) return <PlanDetail plan={plan} aiEnabled={aiEnabled} ai={ai} />;
  if (outing) return <OutingDetail outing={outing} aiEnabled={aiEnabled} ai={ai} />;
  if (!meta.ready) return <Loading />;
  return (
    <div className="page narrow">
      <h1>We couldn’t find this plan</h1>
      <p>It may have been cancelled, or the link may be incomplete.</p>
      <Link className="button" href="/explore">See what’s on this week</Link>
    </div>
  );
}

const KIND: Record<Plan["format"], string> = { "open-plan": "Open plan", community: "Community activity", paid: "Paid experience" };

function PlanDetail({ plan, aiEnabled, ai }: { plan: Plan; aiEnabled: boolean; ai: GeminiMode }) {
  const { state, actions } = useFamilr();
  const past = isPast(state, plan);
  const going = plan.stages.some((stage) => ["confirmed", "attended"].includes(state.stages[stage.id] ?? ""));
  const mine = plan.hostId === "you";
  const talk = openThreads(state).some(({ key }) => key === `plan-${plan.id}`);
  const facts = hostFacts(plan);
  const gaps = [...facts.flatMap(({ value, gap }) => (value ? [] : [gap])), ...(plan.stages.some(({ venueStatus }) => venueStatus) ? [] : ["if the venue is booked"])];
  // What decides it for most people, before the button
  const glance = facts.flatMap(({ name, value }) => (value && !["Bring", "Look for", "Getting in"].includes(name) ? [value] : [])).join(" · ");
  return (
    <article className="page detail">
      <Scene className="detail-art" name={sceneFor(plan)} sizes="(min-width: 1024px) 46rem, 100vw" priority />
      <header className="detail-head">
        <h1>{plan.title}</h1>
        <p className="lede">{plan.summary}</p>
        <p className="muted">
          {KIND[plan.format]} hosted by {mine ? "you" : hostName(state, plan)}, {LOCALITIES[plan.locality]}
        </p>
        {glance ? <p>{glance}</p> : null}
        {plan.circleId ? <p className="muted">Only your circle can see this.</p> : null}
        {mine ? null : <SaveButton id={plan.id} />}
      </header>

      <div className="detail-action">
        {plan.cancelled ? (
          <section className="panel">
            <h2>The host cancelled this plan</h2>
            <p>It was due on {formatDate(plan.stages[0].date)}. You don’t need to do anything.</p>
            <Link className="button" href="/explore">Find something else</Link>
          </section>
        ) : past ? (
          attended(state, plan) ? (
            <>
              <Reconnect plan={plan} />
              <Afterwards plan={plan} />
            </>
          ) : (
            <section className="panel">
              <h2>This one is over</h2>
              <p>It took place on {formatDate(plan.stages[0].date)}.</p>
              <Link className="button" href="/explore">See what’s on this week</Link>
            </section>
          )
        ) : (
          <StageChoices plan={plan} />
        )}
        {talk && !plan.cancelled ? <Link className="button button-outline" href={`/talk/plan-${plan.id}`}>Talk to the group</Link> : null}
        {mine && !past ? (
          <ConfirmButton
            question="Cancel this plan for everyone?"
            confirmLabel="Cancel the plan"
            keepLabel="Keep it"
            onConfirm={() => actions.run({ type: "cancel-plan", planId: plan.id }, { success: "Your plan is cancelled." })}
          >
            Cancel this plan
          </ConfirmButton>
        ) : null}
      </div>

      <div className="detail-info">
        {past || mine || plan.cancelled ? null : <FitNotes item={plan} aiEnabled={aiEnabled} ai={ai} />}
        {past ? null : (
          <section>
            <h2>Before you go</h2>
            <dl className="facts">
              {goodForLine(plan) ? <><dt>Good for</dt><dd>{plan.goodFor}</dd></> : null}
              {plan.bring ? null : <><dt>Bring</dt><dd>Agree the details with your group.</dd></>}
              {facts.map(({ name, value }) => (value ? <Fragment key={name}><dt>{name}</dt><dd>{value}</dd></Fragment> : null))}
              <dt>Your host</dt><dd>{mine ? "You" : `${hostName(state, plan).replace(/^a/, "A")}. familr doesn’t check who hosts are, so meet in public.`}</dd>
              <dt>Changing your mind</dt><dd>{plan.cancellation}</dd>
            </dl>
            {gaps.length ? <p className="hint">The host hasn’t said yet: {new Intl.ListFormat("en-IN").format(gaps)}.</p> : null}
          </section>
        )}
        <section>
          <h2>{past ? "Who was there" : "Who’s going"}</h2>
          <People plan={plan} going={going} />
        </section>
        {mine ? null : <Report kind="plan" id={plan.id} label="Report this plan" />}
      </div>
    </article>
  );
}

/** What a first-timer needs to know. A gap is said once, not filled in. */
function hostFacts(plan: Plan): Array<{ name: string; value?: string; gap: string }> {
  const { details = {} } = plan;
  const levels = LEVELS[plan.interest];
  return [
    { name: "Bring", value: plan.bring || undefined, gap: "what to bring" },
    ...(levels ? [{ name: levels.label, value: levelText(plan.interest, details) || undefined, gap: levels.label.toLowerCase() }] : []),
    { name: "First time?", value: details.firstTimers === undefined ? undefined : details.firstTimers ? "New people are welcome" : "Better if you’ve done this before", gap: "if it suits a first time" },
    ...(plan.interest === "food" ? [{ name: "Food", value: foodFacts(plan).join(". ") || undefined, gap: "what cuisine it is" }] : []),
    { name: "Look for", value: details.landmark, gap: "a landmark" },
    { name: "Getting in", value: details.access, gap: "how easy it is to get in" },
  ];
}

function People({ plan, going }: { plan: Plan; going: boolean }) {
  const { state } = useFamilr();
  const people = peopleAt(state, plan);
  if (!going) return <p>First names are shown only to people who have a place. The host sees yours when you join.</p>;
  if (people.length === 0) return <p>{isPast(state, plan) ? "Just you." : "Just you so far."}</p>;
  return (
    <ul className="people">
      {people.map((person) => <li key={person.id}><Avatar name={person.name} id={person.id} /><div><strong>{person.name}</strong> <span className="muted">{person.note}</span></div></li>)}
    </ul>
  );
}

function OutingDetail({ outing, aiEnabled, ai }: { outing: Outing; aiEnabled: boolean; ai: GeminiMode }) {
  const { state, actions } = useFamilr();
  const visits = state.visits[outing.id] ?? [];
  const today = visits.includes(state.today);
  return (
    <article className="page detail">
      <Scene className="detail-art" name={sceneFor(outing)} sizes="(min-width: 1024px) 46rem, 100vw" priority />
      <header className="detail-head">
        <h1>{outing.title}</h1>
        <p className="lede">{outing.summary}</p>
        <SaveButton id={outing.id} />
      </header>
      <section className="detail-action panel panel-sage">
        <h2>{visits.length > 1 ? "This is becoming yours" : "Go whenever you like"}</h2>
        <p>
          {visits.length === 0
            ? "Nothing to book and nobody to meet. Tell us when you’ve been and we’ll keep it in My Journey."
            : visits.length === 1
              ? "You’ve been once. A second visit is usually when a place starts to feel familiar."
              : visits.length === 2 ? "You’ve been twice." : `You’ve been ${visits.length} times.`}
        </p>
        {visits.length ? <span className="visit-suns" aria-hidden="true">{visits.slice(-12).map((date) => <i key={date} />)}</span> : null}
        {today ? (
          <p className="sent">You went today.</p>
        ) : (
          <button type="button" className="button" onClick={() => actions.run({ type: "log-visit", outingId: outing.id }, { success: "Nice. It’s in My Journey now." })}>
            I went today
          </button>
        )}
        <PlanOuting outing={outing} />
      </section>
      <div className="detail-info">
        <FitNotes item={outing} aiEnabled={aiEnabled} ai={ai} />
        <section>
          <h2>Before you go</h2>
          <dl className="facts">
            <dt>Best time</dt><dd>{formatRange(outing.bestFrom, outing.bestTo)}</dd>
            <dt>Takes about</dt><dd>{outing.minutes}&nbsp;minutes</dd>
            <dt>Cost</dt><dd>{costText(outing.cost)}</dd>
            <dt>Open</dt><dd>{outing.place ? <>{outing.place.hours}<br /></> : null}{openDays(outing)}.{dayStatus(outing, state.today).status === "unknown" ? "" : ` ${dayText(outing, state.today)}`}</dd>
            {outing.place ? <><dt>Address</dt><dd>{outing.place.address}</dd></> : null}
            <dt>Area</dt><dd>{LOCALITIES[outing.locality]}</dd>
            <dt>Good to know</dt><dd>{outing.tip}</dd>
          </dl>
          {outing.interest === "food" ? <FoodNotes outing={outing} /> : null}
          {outing.place ? <p className="hint">Details from <a href={outing.place.source.url} target="_blank" rel="noreferrer">{outing.place.source.name}</a>, checked online on {formatShortDate(outing.place.checkedOn)}. We haven’t visited yet, and hours change, so check before you set out.</p> : null}
        </section>
      </div>
    </article>
  );
}

function FoodNotes({ outing }: { outing: Outing }) {
  const known = foodFacts(outing);
  const { diets } = tagsOf(outing);
  const unknown = (Object.keys(DIETS) as Diet[]).filter((diet) => !diets?.[diet]).map((diet) => DIETS[diet].toLowerCase());
  return (
    <div>
      <h3>About the food</h3>
      {known.length ? <ul>{known.map((fact) => <li key={fact}>{fact}</li>)}</ul> : null}
      <p className="muted">{unknown.length ? `We don’t know if it’s ${new Intl.ListFormat("en-IN", { type: "disjunction" }).format(unknown)}. ` : ""}Call to check anything you need. We can’t promise food is safe for an allergy.</p>
    </div>
  );
}

/** Putting a solo visit in the week makes it likelier to happen */
function PlanOuting({ outing }: { outing: Outing }) {
  const { state, actions } = useFamilr();
  const [date, setDate] = useState(() => nextOpenDay(outing, state, addDays(state.today, 1)) ?? addDays(state.today, 1));
  const closed = dayStatus(outing, date).status === "closed";
  const other = nextOpenDay(outing, state, addDays(date, 1)) ?? nextOpenDay(outing, state);
  const planned = state.social.intentions.filter(({ outingId, date: on }) => outingId === outing.id && on >= state.today);
  return (
    <>
      {planned.map(({ date: on }) => (
        <p key={on}>
          On your week for {formatShortDate(on)}.{" "}
          <Clash outing={outing} on={on} />
          <button type="button" className="button button-quiet" onClick={() => actions.run({ type: "unplan-outing", outingId: outing.id, date: on }, { success: "It’s off your week." })}>Take it off</button>
        </p>
      ))}
      <details className="more">
        <summary>Pick a day for it</summary>
        <form onSubmit={(event) => { event.preventDefault(); actions.run({ type: "plan-outing", outingId: outing.id, date }, { success: `It’s on your week for ${formatShortDate(date)}.` }); }}>
          <TextField label="Day" type="date" path="outing-date" value={date} min={state.today} max={addDays(state.today, 28)} onValue={setDate} />
          <p className="hint" aria-live="polite">{dayText(outing, date)}{dayStatus(outing, date).status === "open" ? ` ${CHECK_HOURS}, as they can change.` : ""}</p>
          {closed && other ? <button type="button" className="button button-quiet" onClick={() => setDate(other)}>Try {formatShortDate(other)}</button> : null}
          <button className="button button-outline" type="submit">Add to my week</button>
        </form>
      </details>
    </>
  );
}

/** A day someone chose has turned out to be shut. It only moves if they say so. */
function Clash({ outing, on }: { outing: Outing; on: string }) {
  const { state, actions } = useFamilr();
  if (dayStatus(outing, on).status !== "closed") return null;
  const other = nextOpenDay(outing, state, addDays(on, 1)) ?? nextOpenDay(outing, state);
  return (
    <span className="over-budget">
      {dayText(outing, on)}{" "}
      {other ? (
        <button
          type="button"
          className="button button-outline"
          onClick={() => actions.run({ type: "plan-outing", outingId: outing.id, date: other }, {
            success: `Moved to ${formatShortDate(other)}.`,
            onDone: () => actions.run({ type: "unplan-outing", outingId: outing.id, date: on }),
          })}
        >
          Move it to {formatShortDate(other)}
        </button>
      ) : null}
    </span>
  );
}
