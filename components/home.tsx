"use client";

import { ChatCircleDotsIcon } from "@phosphor-icons/react/dist/ssr/ChatCircleDots";
import { EnvelopeSimpleIcon } from "@phosphor-icons/react/dist/ssr/EnvelopeSimple";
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
import { PLACE_KINDS, toDo } from "@/lib/domain/places";
import { openInvitations } from "@/lib/domain/practice";
import { ahead, keepsakes, totalOutings } from "@/lib/domain/progress";
import { attendedPlans, findOuting, findPlan, isPast, peopleAt } from "@/lib/domain/selectors";
import { openThreads } from "@/lib/domain/social";
import { formatDate, formatRange, formatShortDate } from "@/lib/domain/time";
import { INTERESTS, type Plan, type State } from "@/lib/domain/types";
import { quietSince, suggestWeek } from "@/lib/domain/week";
import { useKeptPlaces } from "@/lib/maps/places";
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
  const names = useKeptPlaces(state.myPlaces.length > 0);
  if (!meta.ready) return <Loading />;

  const { social, member } = state;
  const coming = ahead(state);
  const next = coming.find(({ status }) => status !== "cancelled") ?? coming[0];
  const later = coming.filter((item) => item !== next);
  const past = keepsakes(state);
  const been = attendedPlans(state);
  const ideas = member ? suggestWeek(state) : [];
  const quiet = member ? quietSince(state) : null;
  const known = new Set([...coming, ...ideas].flatMap(({ plan, outing }) => (plan ?? outing)!.id).concat(been.map(({ id }) => id)));
  const found = search(state, state.preferences);
  const plans = found.plans.filter((plan) => !known.has(plan.id)).slice(0, 2);
  const outings = found.outings.filter((outing) => !known.has(outing.id)).slice(0, 3 - plans.length);
  const shown = new Set((ideas.length ? ideas.map(({ plan, outing }) => (plan ?? outing)!) : [...plans, ...outings]).map(({ id }) => id));
  // What to do next joins the page only where nothing on it says so already
  const answering = toAnswer(state, been)?.id;
  const { lead, more } = nextActions(state);
  const guidance = [lead, ...more].filter(({ kind, item }) =>
    !["upcoming", "returning", ...(next ? ["match", "help", "none"] : [])].includes(kind)
    && !(kind === "recent" && item?.id === answering)
    && !(kind === "match" && item && shown.has(item.id)));
  const saved = state.saved.flatMap((id) => {
    const plan = findPlan(state, id);
    const item = plan && isPast(state, plan) ? undefined : (plan ?? findOuting(state, id));
    return item ?? [];
  });
  const goTo = toDo(state).slice(0, 3);
  const waiting = <Waiting past={been} guidance={guidance} />;
  const hasWaiting = guidance.length + waitingRows(state, been).length > 0;

  return (
    <div className="page home">
      <header className="hello">
        <h1>{member ? `Hello, ${member.name}. What feels right this week?` : "What do you feel like doing this week?"}</h1>
        {next ? <p className="lede">{next.status === "alone" ? "You’ve set aside" : "Your next plan is on"} {formatDate(next.date)}.</p> : null}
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

      {!state.guide && !state.practice && !coming.length && !past.length ? (
        <section className="panel panel-sage">
          <h2>New to familr?</h2>
          <p>I can show you around in a few small steps, or you can practise first with AI members.</p>
          <Link className="button button-outline" href="/start">Show me around</Link>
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
          <ByMood shown={shown}><ul className="previews">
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
          <ByMood shown={shown}><ul className="previews">
            {plans.map((plan) => <PlanPreview key={plan.id} plan={plan} />)}
            {outings.map((outing) => <OutingPreview key={outing.id} outing={outing} />)}
          </ul></ByMood>
          {plans.length + outings.length === 0 ? <p>Nothing matches your last filters. Changing the budget or company usually helps.</p> : null}
        </section>
      )}
      <div className="links">
        <Link href={exploreHref(state.preferences)}>See everything on Explore</Link>
        <Link href="/ask">Not sure? Talk it through</Link>
        <Link href="/ask?help=day">Plan a day with me</Link>
        <Link href="/nearby">See what’s around on a map</Link>
        <Link href="/">Change what you’re looking for</Link>
        <Link href="/start">Show me how familr works</Link>
        {member && !state.myPlaces.length ? <Link href="/places">Your places</Link> : null}
      </div>

      {saved.length ? (
        <section>
          <h2>Saved</h2>
          <ul className="thumbs">{saved.map((item) => <li key={item.id}><Scene name={sceneFor(item)} sizes="6rem" /><Link href={`/plans/${item.id}`}>{item.title}</Link></li>)}</ul>
        </section>
      ) : null}

      {state.myPlaces.length ? (
        <section>
          <h2>Your places</h2>
          {goTo.length ? <ul className="simple-list">{goTo.map((place) => <li key={place.id}><p>{names?.get(place.id)?.name ?? PLACE_KINDS[place.kind].unnamed}{place.on ? `, ${formatShortDate(place.on)}` : ""}</p></li>)}</ul> : <p>You’ve kept {state.myPlaces.length === 1 ? "one place" : `${state.myPlaces.length} places`} from the map.</p>}
          <Link className="text-link" href="/places">See all your places</Link>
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

/** Lives on this page only. How someone feels today isn’t saved anywhere. Choosing one puts a single idea above the list. */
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
        {!idea ? null : idea.item ? (
          <ul className="previews">{"stages" in idea.item ? <PlanPreview plan={idea.item} /> : <OutingPreview outing={idea.item} />}</ul>
        ) : (
          <p>{idea.title} {idea.text} <Link href={idea.href}>{idea.link}</Link></p>
        )}
      </div>
      {children}
    </>
  );
}

type Row = { key: string; icon: ReactNode; text: string; href: string; link: string; count?: number; putAway?: string };
const WAITING_SHOWN = 4;

const toAnswer = (state: State, past: Plan[]) => past.find((plan) => !state.reconnections[plan.id] && peopleAt(state, plan).length > 0);

/** Things only the member can answer, most personal first */
function waitingRows(state: State, past: Plan[]): Row[] {
  const { social } = state;
  const answer = toAnswer(state, past);
  const icon = { size: 24, weight: "duotone" as const, "aria-hidden": true };
  return [
    ...(answer ? [{ key: "answer", icon: <HandWavingIcon {...icon} />, text: `How was ${lowerFirst(answer.title)}? You can say privately who you’d meet again.`, href: `/plans/${answer.id}`, link: "Answer or skip" }] : []),
    ...openInvitations(state).map(({ id, kind, personId }) => ({ key: id, icon: <EnvelopeSimpleIcon {...icon} />, text: "", href: "/circles", link: `${state.people[personId]?.name} ${kind === "hello" ? "would like to say hello" : "is inviting you along"}` })),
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
  const added = (kinds: Action[]): Row[] => kinds.map(({ key, kind, title, text, href, link, deadline, dismissible }) => {
    const Icon = NEXT_ICONS[kind];
    return { key, href, link, icon: <Icon size={24} weight="duotone" aria-hidden />, text: `${/[?!.]$/.test(title) ? title : `${title}.`} ${text}${deadline ? ` Yours until ${formatMoment(deadline)}.` : ""}`, ...(dismissible ? { putAway: title } : {}) };
  });
  // Something that runs out goes first. The rest never pushes what someone is waiting on out of sight.
  const rows = [...added(guidance.filter(({ kind }) => kind === "change")), ...(all ? theirs : theirs.slice(0, WAITING_SHOWN)), ...added(guidance.filter(({ kind }) => kind !== "change"))];
  if (!rows.length) return null;
  const waits = theirs.length > 0 || guidance.some(({ kind }) => ["change", "recent", "related"].includes(kind));
  return (
    <section className="waiting">
      <h2>{waits ? "Waiting for you" : "A good next step"}</h2>
      <ul>
        {rows.map(({ key, icon, text, href, link, count, putAway }) => (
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
      {theirs.length > WAITING_SHOWN && !all ? <button type="button" className="button button-quiet" onClick={() => setAll(true)}>Show all {theirs.length}</button> : null}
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
