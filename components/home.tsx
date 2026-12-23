"use client";

import { ChatCircleDotsIcon } from "@phosphor-icons/react/dist/ssr/ChatCircleDots";
import { HandHeartIcon } from "@phosphor-icons/react/dist/ssr/HandHeart";
import { HandWavingIcon } from "@phosphor-icons/react/dist/ssr/HandWaving";
import { HourglassMediumIcon } from "@phosphor-icons/react/dist/ssr/HourglassMedium";
import { SunHorizonIcon } from "@phosphor-icons/react/dist/ssr/SunHorizon";
import { UsersThreeIcon } from "@phosphor-icons/react/dist/ssr/UsersThree";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { demandTotals } from "@/lib/domain/demand";
import { search } from "@/lib/domain/fit";
import { forMood, MOODS, nextActions, type Action, type ActionKind, type Mood } from "@/lib/domain/next";
import { ahead, keepsakes, totalOutings } from "@/lib/domain/progress";
import { attendedPlans, findOuting, findPlan, isPast, peopleAt } from "@/lib/domain/selectors";
import { openThreads } from "@/lib/domain/social";
import { formatDate, formatRange, formatShortDate } from "@/lib/domain/time";
import { INTERESTS, type Plan, type State } from "@/lib/domain/types";
import { suggestWeek } from "@/lib/domain/week";
import { exploreHref } from "@/lib/preferences";
import { sceneFor } from "@/lib/scenes";
import { Account } from "./account";
import { Dashboard } from "./dashboard";
import { useFamilr } from "./familr-provider";
import { InterestTiles } from "./interest-tiles";
import { Loading } from "./loading";
import { AheadCard, NextCard, PastCard } from "./plan-cards";
import { OutingPreview, PlanPreview } from "./previews";
import { formatMoment } from "./when";
import { Scene } from "./scene";

const FIRST_SHOWN = 6;
const PAST_SHOWN = 6;

export function Home() {
  const { state, actions, meta } = useFamilr();
  const router = useRouter();
  const [all, setAll] = useState(false);
  if (!meta.ready) return <Loading />;

  const { social, member } = state;
  const coming = ahead(state);
  const { lead, more } = nextActions(state);
  const soonest = coming.find(({ status }) => status !== "cancelled") ?? coming[0];
  // A place that runs out, or a day that no longer works, takes the big card
  const urgent = lead.kind === "change" ? coming.find(({ plan, outing, status }) => status !== "cancelled" && (plan ?? outing)?.id === lead.item?.id) : undefined;
  const next = urgent ?? soonest;
  const later = coming.filter((item) => item !== next);
  const returning = [lead, ...more].find(({ kind }) => kind === "returning");
  // With something in the week already, only what follows from it is added
  const guidance = [lead, ...more].filter(({ kind }) => !["upcoming", "returning", ...(next ? ["match", "help", "none"] : [])].includes(kind));
  const guided = new Set(guidance.flatMap(({ item }) => item?.id ?? []));
  const past = keepsakes(state);
  const been = attendedPlans(state);
  const ideas = member ? suggestWeek(state).filter(({ plan, outing }) => !guided.has((plan ?? outing)!.id)) : [];
  const known = new Set([...coming, ...ideas].flatMap(({ plan, outing }) => (plan ?? outing)!.id).concat(been.map(({ id }) => id), [...guided]));
  const found = search(state, state.preferences);
  const plans = found.plans.filter((plan) => !known.has(plan.id)).slice(0, 2);
  const outings = found.outings.filter((outing) => !known.has(outing.id)).slice(0, 3 - plans.length);
  const saved = state.saved.flatMap((id) => {
    const plan = findPlan(state, id);
    const item = plan && isPast(state, plan) ? undefined : (plan ?? findOuting(state, id));
    return item ?? [];
  });
  // An answer the guidance already asks for isn’t asked for twice
  const unasked = been.filter(({ id }) => !guided.has(id));
  const waiting = <Waiting past={unasked} guidance={guidance} />;
  const hasWaiting = guidance.length + waitingRows(state, unasked).length > 0;

  return (
    <div className="page home">
      <header className="hello">
        <h1>{member ? `Hello, ${member.name}. What feels right this week?` : "What do you feel like doing this week?"}</h1>
        {soonest ? <p className="lede">{soonest.status === "alone" ? "You’ve set aside" : "Your next plan is on"} {formatDate(soonest.date)}.</p> : null}
      </header>

      {next ? (
        <div className={hasWaiting ? "home-top" : undefined}>
          <section>
            <h2>Coming up</h2>
            <NextCard item={next} />
          </section>
          {waiting}
        </div>
      ) : (
        <>
          <section className="first">
            <Scene name="first-day" sizes="(min-width: 1024px) 34rem, 100vw" priority />
            <div className="first-words">
              <h2>{past.length ? "What would you enjoy next?" : "What would you enjoy first?"}</h2>
              <p>Pick one. You can go alone or with a few others, and nothing is booked until you say so.</p>
              <InterestTiles value={[]} onToggle={(interest) => router.push(exploreHref({ ...state.preferences, interests: [interest] }))} />
            </div>
          </section>
          {waiting}
        </>
      )}

      {returning ? (
        <section className="panel">
          <h2>{returning.title}</h2>
          <p>{returning.text}</p>
          <div className="actions">
            <Link className="button" href={returning.href}>{returning.link}</Link>
            <Link className="button button-quiet" href="/">Change what I’m looking for</Link>
          </div>
        </section>
      ) : null}

      {member ? <Dashboard onDay={() => flushSync(() => setAll(true))} /> : null}

      {later.length ? (
        <section>
          <h2>After that</h2>
          <ul className="trip-cards">{(all ? later : later.slice(0, FIRST_SHOWN)).map((item) => <AheadCard key={item.key} item={item} id={coming.find(({ date }) => date === item.date) === item ? `day-${item.date}` : undefined} />)}</ul>
          {later.length > FIRST_SHOWN && !all ? <button type="button" className="button button-outline" onClick={() => setAll(true)}>Show all {later.length}</button> : null}
        </section>
      ) : null}

      {past.length ? (
        <section>
          <div className="heading-row"><h2>Familiar so far</h2>{past.length > PAST_SHOWN ? <Link className="text-link" href="/journey">See all {totalOutings(state)} times out</Link> : null}</div>
          <ul className="keepsakes keepsakes-row" tabIndex={0} aria-label="Where you’ve been, latest first">{past.slice(0, PAST_SHOWN).map((item) => <PastCard key={item.key} item={item} />)}</ul>
        </section>
      ) : null}

      {ideas.length ? (
        <section>
          <h2>A few ideas for your week</h2>
          <p>Keep the ones you like. Nothing is booked until you say so.</p>
          <ByMood shown={guided}><ul className="previews">
            {ideas.map(({ plan, outing, date, reason }) => {
              const item = (plan ?? outing)!;
              return (
                <li key={item.id} className="preview">
                  <Scene name={sceneFor(item)} className="preview-art" />
                  <div className="preview-body">
                    <h3><Link href={`/plans/${item.id}`}>{item.title}</Link></h3>
                    <p>{formatShortDate(date)}{plan ? `, ${formatRange(plan.stages[0].start, plan.stages[0].end)}, with other people` : ", on your own"}</p>
                    <p className="preview-reason">{reason}</p>
                    {outing ? <button type="button" className="button button-outline" aria-label={`Add ${outing.title} to your week`} onClick={() => actions.run({ type: "plan-outing", outingId: outing.id, date }, { success: `It’s on your week for ${formatShortDate(date)}.` })}>Add to my week</button> : null}
                  </div>
                </li>
              );
            })}
          </ul></ByMood>
          <Link className="text-link" href="/journey">Change or switch off suggestions</Link>
        </section>
      ) : (
        <section>
          <h2>{coming.length ? "If you have more time" : "A few places to start"}</h2>
          <ByMood shown={guided}><ul className="previews">
            {plans.map((plan) => <PlanPreview key={plan.id} plan={plan} />)}
            {outings.map((outing) => <OutingPreview key={outing.id} outing={outing} />)}
          </ul></ByMood>
          {plans.length + outings.length === 0 ? <p>Nothing else fits your usual choices. You can widen them on Explore.</p> : null}
        </section>
      )}
      <div className="links">
        <Link href={exploreHref(state.preferences)}>See everything on Explore</Link>
        <Link href="/ask">Not sure? Talk it through</Link>
        <Link href="/">Change what you’re looking for</Link>
      </div>

      {saved.length ? (
        <section>
          <h2>Saved</h2>
          <ul className="thumbs">{saved.map((item) => <li key={item.id}><Scene name={sceneFor(item)} sizes="6rem" /><Link href={`/plans/${item.id}`}>{item.title}</Link></li>)}</ul>
        </section>
      ) : null}

      {member ? <Help /> : null}

      {past.length ? (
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
      ) : null}
      {meta.live ? <Account /> : null}
    </div>
  );
}

/** Lives on this page only. How someone feels today isn’t saved anywhere. Choosing one swaps the list for a single idea. */
function ByMood({ shown, children }: { shown: ReadonlySet<string>; children: ReactNode }) {
  const { state } = useFamilr();
  const [mood, setMood] = useState<Mood | null>(null);
  const idea = mood ? forMood(state, mood, shown) : null;
  return (
    <>
      <div className="actions" role="group" aria-label="What feels right today? We don’t keep this.">
        {(Object.keys(MOODS) as Mood[]).map((each) => <button key={each} type="button" className="button button-outline mood" aria-pressed={mood === each} onClick={() => setMood(mood === each ? null : each)}>{MOODS[each]}</button>)}
      </div>
      <div className="mood-ideas" aria-live="polite">
        {!idea ? children : idea.item ? (
          <ul className="previews">{"stages" in idea.item ? <PlanPreview plan={idea.item} /> : <OutingPreview outing={idea.item} />}</ul>
        ) : (
          <p>{idea.title} {idea.text} <Link href={idea.href}>{idea.link}</Link></p>
        )}
      </div>
    </>
  );
}

type Row = { key: string; icon: ReactNode; text: string; href: string; link: string; count?: number; putAway?: string };
const WAITING_SHOWN = 4;

/** Things only the member can answer, most personal first */
function waitingRows(state: State, past: Plan[]): Row[] {
  const { social } = state;
  const toAnswer = past.find((plan) => !state.reconnections[plan.id] && peopleAt(state, plan).length > 0);
  const icon = { size: 24, weight: "duotone" as const, "aria-hidden": true };
  return [
    ...(toAnswer ? [{ key: "answer", icon: <HandWavingIcon {...icon} />, text: `How was ${lowerFirst(toAnswer.title)}? You can say privately who you’d meet again.`, href: `/plans/${toAnswer.id}`, link: "Answer or skip" }] : []),
    ...social.requests.filter(({ role, status }) => role === "asker" && status === "offered").map((request) => ({ key: request.id, icon: <HandHeartIcon {...icon} />, text: "", href: "/buddy", link: `${request.person?.name} has offered to help you` })),
    ...social.circles.filter(({ status }) => status === "invited").map((circle) => ({ key: circle.id, icon: <UsersThreeIcon {...icon} />, text: "", href: "/circles", link: `You’re invited to ${circle.name}` })),
    ...openThreads(state).filter(({ key }) => social.unread[key]).map(({ key, title }) => ({ key, icon: <ChatCircleDotsIcon {...icon} />, text: "", href: `/talk/${key}`, link: title, count: social.unread[key] })),
  ];
}

const NEXT_ICONS: Record<ActionKind, typeof HandHeartIcon> = {
  change: HourglassMediumIcon, upcoming: HourglassMediumIcon, recent: HandWavingIcon, returning: HandWavingIcon,
  match: SunHorizonIcon, related: SunHorizonIcon, none: SunHorizonIcon, help: HandHeartIcon,
};

function Waiting({ past, guidance }: { past: Plan[]; guidance: Action[] }) {
  const { state, actions } = useFamilr();
  const [all, setAll] = useState(false);
  const theirs = waitingRows(state, past);
  const rows: Row[] = [
    ...guidance.map(({ key, kind, title, text, href, link, deadline, dismissible }) => {
      const Icon = NEXT_ICONS[kind];
      return { key, href, link, icon: <Icon size={24} weight="duotone" aria-hidden />, text: `${/[?!.]$/.test(title) ? title : `${title}.`} ${text}${deadline ? ` Yours until ${formatMoment(deadline)}.` : ""}`, ...(dismissible ? { putAway: title } : {}) };
    }),
    ...theirs,
  ];
  if (!rows.length) return null;
  const waits = theirs.length > 0 || guidance.some(({ kind }) => ["change", "recent", "related"].includes(kind));
  return (
    <section className="waiting">
      <h2>{waits ? "Waiting for you" : "A good next step"}</h2>
      <ul>
        {(all ? rows : rows.slice(0, WAITING_SHOWN)).map(({ key, icon, text, href, link, count, putAway }) => (
          <li key={key}>
            {icon}
            <div>
              {text ? <p>{text}</p> : null}
              <Link href={href}>{link}</Link>
              {count ? <span className="count">{count} new</span> : null}
              {putAway ? <button type="button" className="button button-quiet" aria-label={`Not now: ${putAway}`} onClick={() => actions.run({ type: "dismiss", key })}>Not now</button> : null}
            </div>
          </li>
        ))}
      </ul>
      {rows.length > WAITING_SHOWN && !all ? <button type="button" className="button button-quiet" onClick={() => setAll(true)}>Show all {rows.length}</button> : null}
    </section>
  );
}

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
