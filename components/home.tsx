"use client";

import Link from "next/link";
import { demandTotals } from "@/lib/domain/demand";
import { search } from "@/lib/domain/fit";
import { attendedPlans, findOuting, findPlan, isPast, peopleAt, upcomingPlans } from "@/lib/domain/selectors";
import { openThreads } from "@/lib/domain/social";
import { formatRange, formatShortDate } from "@/lib/domain/time";
import { INTERESTS, type Plan, type StageStatus } from "@/lib/domain/types";
import { quietSince, suggestWeek } from "@/lib/domain/week";
import { exploreHref } from "@/lib/preferences";
import { Account } from "./account";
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

  const { social } = state;
  const upcoming = upcomingPlans(state);
  const intentions = social.intentions.flatMap(({ outingId, date }) => {
    const outing = findOuting(state, outingId);
    return outing && date >= state.today ? [{ outing, date }] : [];
  });
  const ideas = state.member ? suggestWeek(state) : [];
  const quiet = state.member ? quietSince(state) : null;
  const unread = openThreads(state).filter(({ key }) => social.unread[key]);
  const offers = social.requests.filter(({ role, status }) => role === "asker" && status === "offered");
  const joined = new Set(social.communities.filter((community) => community.joined).map(({ id }) => id));
  const news = social.posts.filter((post) => joined.has(post.communityId)).slice(0, 3);
  const invited = social.circles.filter(({ status }) => status === "invited");
  const past = attendedPlans(state);
  const toAnswer = past.find((plan) => !state.reconnections[plan.id] && peopleAt(state, plan).length > 0);
  const known = new Set([...upcoming, ...past, ...ideas.flatMap(({ plan }) => plan ?? [])].map((plan) => plan.id));
  const found = search(state, state.preferences);
  const plans = found.plans.filter((plan) => !known.has(plan.id)).slice(0, 2);
  const outings = found.outings.filter((outing) => ![...ideas, ...intentions].some((each) => each.outing === outing)).slice(0, 3 - plans.length);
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

      {unread.length || offers.length || invited.length ? (
        <section>
          <h2>Waiting for you</h2>
          <ul className="simple-list">
            {offers.map((request) => <li key={request.id}><Link href="/buddy">{request.person?.name} has offered to help you</Link></li>)}
            {invited.map((circle) => <li key={circle.id}><Link href="/circles">You’re invited to {circle.name}</Link></li>)}
            {unread.map(({ key, title }) => <li key={key}><Link href={`/talk/${key}`}>{title}</Link> <span className="count">{social.unread[key]} new</span></li>)}
          </ul>
        </section>
      ) : null}

      {upcoming.length || intentions.length ? (
        <section>
          <h2>Coming up</h2>
          <ul className="agenda">
            {upcoming.map((plan) => <AgendaItem key={plan.id} plan={plan} />)}
            {intentions.map(({ outing, date }) => (
              <li key={`${outing.id}-${date}`}>
                <h3><Link href={`/plans/${outing.id}`}>{outing.title}</Link></h3>
                <p>{formatShortDate(date)}, on your own</p>
                <button type="button" className="button button-quiet" aria-label={`Take ${outing.title} off your week`} onClick={() => actions.run({ type: "unplan-outing", outingId: outing.id, date }, { success: "It’s off your week." })}>Take it off</button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {quiet ? (
        <section className="panel">
          <h2>It’s been a while since {lowerFirst(quiet.title)}</h2>
          <p>Fancy that again, or has what you enjoy changed?</p>
          <div className="actions">
            <Link className="button" href={quiet.href}>Do it again</Link>
            <Link className="button button-quiet" href="/explore">Look for something else</Link>
          </div>
        </section>
      ) : null}

      {ideas.length ? (
        <section>
          <h2>A few ideas for your week</h2>
          <p>Keep the ones you like. Nothing is booked until you say so.</p>
          <ul className="cards">
            {ideas.map(({ plan, outing, date, reason }) => {
              const item = (plan ?? outing)!;
              return (
                <li key={item.id}>
                  <h3><Link href={`/plans/${item.id}`}>{item.title}</Link></h3>
                  <p>{formatShortDate(date)}{plan ? `, ${formatRange(plan.stages[0].start, plan.stages[0].end)}, with other people` : ", on your own"}</p>
                  <p className="muted">{reason}</p>
                  {outing ? (
                    <button type="button" className="button button-outline" aria-label={`Add ${outing.title} to your week`} onClick={() => actions.run({ type: "plan-outing", outingId: outing.id, date }, { success: `It’s on your week for ${formatShortDate(date)}.` })}>Add to my week</button>
                  ) : <Link className="button button-outline" href={`/plans/${item.id}`}>See the plan</Link>}
                </li>
              );
            })}
          </ul>
          <Link className="text-link" href="/journey">Change or switch off suggestions</Link>
        </section>
      ) : null}

      <section>
        <h2>{upcoming.length ? "If you have more time" : "A few places to start"}</h2>
        <ul className="previews">
          {plans.map((plan) => <PlanPreview key={plan.id} plan={plan} />)}
          {outings.map((outing) => <OutingPreview key={outing.id} outing={outing} />)}
        </ul>
        {plans.length + outings.length === 0 ? <p>Nothing matches your last filters. Changing the budget or company usually helps.</p> : null}
        <div className="links">
          <Link href={exploreHref(state.preferences)}>See everything on Explore</Link>
          <Link href="/ask">Not sure? Talk it through</Link>
        </div>
      </section>

      {news.length ? (
        <section>
          <h2>From your communities</h2>
          <ul className="simple-list">{news.map((post) => <li key={post.id}><Link href={`/community/${post.communityId}`}>{shorten(post.body)}</Link></li>)}</ul>
        </section>
      ) : null}

      {state.member ? <Help /> : null}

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

const shorten = (text: string) => (text.length > 80 ? `${text.slice(0, text.lastIndexOf(" ", 79))}…` : text);

/** One small way to help, taken from what people need now */
function Help() {
  const { state } = useFamilr();
  const { posts, communities, openRequests, buddy } = state.social;
  const question = posts.find((post) => !post.mine && ["question", "request"].includes(post.kind) && post.replies.length === 0);
  const wanted = demandTotals(state)[0];
  if (buddy?.status === "approved" && !buddy.paused && openRequests.length) {
    return <section className="panel panel-sage"><h2>Someone could use a hand</h2><p>{openRequests[0]!.details}</p><Link className="button button-outline" href="/buddy">See requests</Link></section>;
  }
  if (question) {
    return (
      <section className="panel panel-sage">
        <h2>Do you know this one?</h2>
        <p>{question.body}</p>
        <Link className="button button-outline" href={`/community/${question.communityId}`}>Answer in {communities.find(({ id }) => id === question.communityId)?.name ?? "the community"}</Link>
      </section>
    );
  }
  if (!wanted) return null;
  return <section className="panel panel-sage"><h2>People want {INTERESTS[wanted.interest].toLowerCase()}</h2><p>{wanted.label}. You could be the one who starts it.</p><Link className="button button-outline" href="/create">Host something small</Link></section>;
}

const lowerFirst = (text: string) => (/^(Saturday|Sunday)/.test(text) ? text : text.charAt(0).toLowerCase() + text.slice(1));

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
