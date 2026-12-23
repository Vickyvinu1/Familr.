"use client";

import Link from "next/link";
import { attended, findOuting, findPlan, hostName, isPast, peopleAt } from "@/lib/domain/selectors";
import { formatDate, formatRange } from "@/lib/domain/time";
import { LOCALITIES, type Outing, type Plan } from "@/lib/domain/types";
import { ConfirmButton } from "./confirm-button";
import { Doorway } from "./doorway";
import { useFamilr } from "./familr-provider";
import { FitNotes } from "./fit-notes";
import { Loading } from "./loading";
import { costText } from "./previews";
import { Reconnect } from "./reconnect";
import { SaveButton } from "./save-button";
import { StageChoices } from "./stage-choices";

export function PlanPage({ id, aiEnabled }: { id: string; aiEnabled: boolean }) {
  const { state, meta } = useFamilr();
  const plan = findPlan(state, id);
  const outing = findOuting(state, id);
  if (plan) return <PlanDetail plan={plan} aiEnabled={aiEnabled} />;
  if (outing) return <OutingDetail outing={outing} aiEnabled={aiEnabled} />;
  if (!meta.ready) return <Loading />;
  return (
    <div className="page narrow">
      <h1>We couldn’t find this plan</h1>
      <p>It may have been cancelled, or the link may be incomplete.</p>
      <Link className="button" href="/explore">See what’s on this week</Link>
    </div>
  );
}

function PlanDetail({ plan, aiEnabled }: { plan: Plan; aiEnabled: boolean }) {
  const { state, actions } = useFamilr();
  const past = isPast(state, plan);
  const going = plan.stages.some((stage) => ["confirmed", "attended"].includes(state.stages[stage.id] ?? ""));
  const mine = plan.hostId === "you";
  return (
    <article className="page detail">
      <Doorway className="detail-art" scene={plan.interest} time={plan.stages[0].start} />
      <header className="detail-head">
        <h1>{plan.title}</h1>
        <p className="lede">{plan.summary}</p>
        <p className="muted">
          {plan.format === "community" ? "Community activity" : "Open plan"} hosted by {mine ? "you" : hostName(state, plan)}, {LOCALITIES[plan.locality]}
        </p>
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
            <Reconnect plan={plan} />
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
        {past || mine || plan.cancelled ? null : <FitNotes item={plan} aiEnabled={aiEnabled} />}
        <section>
          <h2>Before you go</h2>
          <dl className="facts">
            <dt>Good for</dt><dd>{plan.goodFor}</dd>
            <dt>Bring</dt><dd>{plan.bring}</dd>
            <dt>Changing your mind</dt><dd>{plan.cancellation}</dd>
          </dl>
        </section>
        <section>
          <h2>Who’s going</h2>
          <People plan={plan} going={going} />
        </section>
      </div>
    </article>
  );
}

function People({ plan, going }: { plan: Plan; going: boolean }) {
  const { state } = useFamilr();
  const people = peopleAt(state, plan);
  if (!going) return <p>First names are shown only to people who have a place. The host sees yours when you join.</p>;
  if (people.length === 0) return <p>Just you so far.</p>;
  return (
    <ul className="people">
      {people.map((person) => <li key={person.id}><strong>{person.name}</strong> <span className="muted">{person.note}</span></li>)}
    </ul>
  );
}

function OutingDetail({ outing, aiEnabled }: { outing: Outing; aiEnabled: boolean }) {
  const { state, actions } = useFamilr();
  const visits = state.visits[outing.id] ?? [];
  const today = visits.includes(state.today);
  return (
    <article className="page detail">
      <Doorway className="detail-art" scene={outing.scene ?? outing.interest} time={outing.bestFrom} />
      <header className="detail-head">
        <h1>{outing.title}</h1>
        <p className="lede">{outing.summary}</p>
        <SaveButton id={outing.id} />
      </header>
      <section className="detail-action panel panel-sage">
        <h2>{visits.length > 1 ? "This is becoming yours" : "Go whenever you like"}</h2>
        <p>
          {visits.length === 0
            ? "Nothing to book and nobody to meet. Tell us when you’ve been and we’ll keep it on your Home page."
            : visits.length === 1
              ? "You’ve been once. A second visit is usually when a place starts to feel familiar."
              : `You’ve been ${visits.length} times.`}
        </p>
        {today ? (
          <p className="sent">You went today.</p>
        ) : (
          <button type="button" className="button" onClick={() => actions.run({ type: "log-visit", outingId: outing.id }, { success: "Nice. It’s on your Home page now." })}>
            I went today
          </button>
        )}
      </section>
      <div className="detail-info">
        <FitNotes item={outing} aiEnabled={aiEnabled} />
        <section>
          <h2>Before you go</h2>
          <dl className="facts">
            <dt>Best time</dt><dd>{formatRange(outing.bestFrom, outing.bestTo)}</dd>
            <dt>Takes about</dt><dd>{outing.minutes}&nbsp;minutes</dd>
            <dt>Cost</dt><dd>{costText(outing.cost)}</dd>
            <dt>Area</dt><dd>{LOCALITIES[outing.locality]}</dd>
            <dt>Good to know</dt><dd>{outing.tip}</dd>
          </dl>
        </section>
      </div>
    </article>
  );
}
