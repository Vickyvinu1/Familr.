"use client";

import Link from "next/link";
import { search } from "@/lib/domain/fit";
import { attendedPlans, findOuting, findPlan, isPast, peopleAt, upcomingPlans } from "@/lib/domain/selectors";
import { formatRange, formatShortDate } from "@/lib/domain/time";
import type { Plan, StageStatus } from "@/lib/domain/types";
import { exploreHref } from "@/lib/preferences";
import { ConfirmButton } from "./confirm-button";
import { useFamilr } from "./familr-provider";
import { Loading } from "./loading";
import { OutingPreview, PlanPreview } from "./previews";

const STATUS: Partial<Record<StageStatus, string>> = {
  confirmed: "Confirmed",
  waitlisted: "On the waitlist, not confirmed",
  offered: "A place opened. Confirm it to go",
};

export function Home() {
  const { state, actions, meta } = useFamilr();
  if (!meta.ready) return <Loading />;

  const upcoming = upcomingPlans(state);
  const past = attendedPlans(state);
  const toAnswer = past.find((plan) => !state.reconnections[plan.id] && peopleAt(state, plan).length > 0);
  const known = new Set([...upcoming, ...past].map((plan) => plan.id));
  const found = search(state, state.preferences);
  const plans = found.plans.filter((plan) => !known.has(plan.id)).slice(0, 2);
  const outings = found.outings.slice(0, 3 - plans.length);
  const visits = Object.entries(state.visits).flatMap(([id, dates]) => {
    const outing = findOuting(state, id);
    return outing ? { outing, count: dates.length } : [];
  });
  const saved = state.saved.flatMap((id) => {
    const plan = findPlan(state, id);
    const item = plan && isPast(state, plan) ? undefined : (plan ?? findOuting(state, id));
    return item ?? [];
  });

  return (
    <div className="page">
      <h1>{state.member ? `Hello, ${state.member.name}. What feels right this week?` : "What do you feel like doing this week?"}</h1>

      {toAnswer ? (
        <section className="panel panel-butter">
          <h2>How was {lowerFirst(toAnswer.title)}?</h2>
          <p>If you’d enjoy meeting anyone again, you can say so privately.</p>
          <Link className="button" href={`/plans/${toAnswer.id}`}>Answer or skip</Link>
        </section>
      ) : null}

      {upcoming.length ? (
        <section>
          <h2>Coming up</h2>
          <ul className="agenda">{upcoming.map((plan) => <AgendaItem key={plan.id} plan={plan} />)}</ul>
        </section>
      ) : null}

      <section>
        <h2>{upcoming.length ? "If you have more time" : "A few places to start"}</h2>
        <ul className="previews">
          {plans.map((plan) => <PlanPreview key={plan.id} plan={plan} />)}
          {outings.map((outing) => <OutingPreview key={outing.id} outing={outing} />)}
        </ul>
        {plans.length + outings.length === 0 ? <p>Nothing matches your last filters. Changing the budget or company usually helps.</p> : null}
        <Link className="text-link" href={exploreHref(state.preferences)}>See everything on Explore</Link>
      </section>

      {saved.length ? (
        <section>
          <h2>Saved</h2>
          <ul className="simple-list">{saved.map((item) => <li key={item.id}><Link href={`/plans/${item.id}`}>{item.title}</Link></li>)}</ul>
        </section>
      ) : null}

      {past.length || visits.length ? (
        <section>
          <h2>Familiar so far</h2>
          <ul className="simple-list">
            {past.map((plan) => <li key={plan.id}><Link href={`/plans/${plan.id}`}>{plan.title}</Link> <span className="muted">{formatShortDate(plan.stages[0].date)}</span></li>)}
            {visits.map(({ outing, count }) => <li key={outing.id}><Link href={`/plans/${outing.id}`}>{outing.title}</Link> <span className="muted">{count === 1 ? "Once" : `${count} times`}</span></li>)}
          </ul>
          <div className="share">
            <p>Know someone who’s about to move here?</p>
            <button
              type="button"
              className="button button-outline"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(window.location.origin);
                  actions.notify("Link copied. It opens familr, not your plans.");
                } catch {
                  actions.notify(`Copying is blocked. The link is ${window.location.origin}`, "error");
                }
              }}
            >
              Copy a link to familr
            </button>
          </div>
        </section>
      ) : null}
      {meta.live ? <Account /> : null}
    </div>
  );
}

const lowerFirst = (text: string) => (/^(Saturday|Sunday)/.test(text) ? text : text.charAt(0).toLowerCase() + text.slice(1));

function Account() {
  const { state, actions } = useFamilr();
  if (!state.account) {
    return (
      <section className="account" id="account">
        <h2>Already a member?</h2>
        <button type="button" className="button button-outline" onClick={actions.signIn}>Sign in</button>
      </section>
    );
  }
  return (
    <section className="account" id="account">
      <h2>Your account</h2>
      <p>Signed in as {state.account.email}</p>
      <button type="button" className="button button-outline" onClick={actions.signOut}>Sign out</button>
      <ConfirmButton
        question="Delete your account, your plans and your connections? This can’t be undone."
        confirmLabel="Delete everything"
        keepLabel="Keep my account"
        onConfirm={actions.deleteAccount}
      >
        Delete my account
      </ConfirmButton>
    </section>
  );
}

function AgendaItem({ plan }: { plan: Plan }) {
  const { state } = useFamilr();
  return (
    <li>
      <h3><Link href={`/plans/${plan.id}`}>{plan.title}</Link></h3>
      <ul>
        {plan.stages.map((stage) => {
          const status = plan.cancelled && state.stages[stage.id] ? "Cancelled by the host" : STATUS[state.stages[stage.id] ?? "cancelled"];
          return status ? (
            <li key={stage.id}>
              {stage.title}, {formatShortDate(stage.date)}, {formatRange(stage.start, stage.end)}
              <br /><strong>{status}</strong>
            </li>
          ) : null;
        })}
      </ul>
    </li>
  );
}
