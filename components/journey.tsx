"use client";

import Link from "next/link";
import { useState } from "react";
import { keepsakes, totalOutings, type Keepsake } from "@/lib/domain/progress";
import { attendedPlans, connections, findPlan } from "@/lib/domain/selectors";
import { contributions, usableCredits } from "@/lib/domain/social";
import { CHALLENGES, MOTIVATIONS, type AwardKind, type ChallengeId, type Motivation, type Standing } from "@/lib/domain/social-types";
import { addDays, formatShortDate } from "@/lib/domain/time";
import type { State } from "@/lib/domain/types";
import { challengeProgress } from "@/lib/domain/week";
import type { SceneName } from "@/lib/scenes";
import { Account } from "./account";
import { Avatars } from "./avatar";
import { MilestonePath, TimesOut } from "./dashboard";
import { useFamilr } from "./familr-provider";
import { CheckField, SelectField, TextField, WordsField } from "./fields";
import { Loading } from "./loading";
import { PastCard } from "./plan-cards";
import { PageHead, Scene } from "./scene";
import { formatWhen } from "./when";

const WHAT: Record<AwardKind, string> = {
  "took-part": "Took part in a plan",
  solo: "Went somewhere alone",
  milestone: "Reached a milestone",
  hosted: "Hosted a plan people came to",
  helped: "Gave an answer that helped",
  buddied: "Helped as a City Buddy",
  sponsored: "Gave away a place",
};
const RECENT = 8;
/** What someone cares about most comes first */
const ORDER: Record<Motivation, Array<"been" | "far" | "helped">> = {
  experiences: ["been", "far", "helped"],
  recognition: ["far", "been", "helped"],
  impact: ["helped", "been", "far"],
};
const times = (count: number) => (count === 1 ? "once" : count === 2 ? "twice" : `${count} times`);

export function Journey() {
  const { state, actions, meta } = useFamilr();
  if (!meta.ready) return <Loading />;
  if (!state.member) {
    return (
      <div className="page narrow">
        <PageHead scene="first-day" title="Your journey starts with one thing you enjoy"><p className="lede">Places you’ve been, people you’ve met and help you’ve given will collect here. Only you can see it.</p></PageHead>
        <div className="actions">
          <Link className="button" href="/explore">Find something to do</Link>
          {meta.live ? <button type="button" className="button button-outline" onClick={actions.signIn}>Sign in</button> : null}
        </div>
      </div>
    );
  }
  const sections = { been: <Been key="been" />, far: <SoFar key="far" />, helped: <Helped key="helped" /> };
  return (
    <div className="page journey">
      <PageHead scene="photo-walk" title={headline(state)}>
        <p className="lede">Only you can see this page.</p>
        <MilestonePath state={state} heading={false} />
      </PageHead>
      <Fairness />
      {ORDER[state.social.settings.motivation].map((name) => sections[name])}
      <Challenge />
      <Routine />
      <Notes />
      <Preferences key={JSON.stringify(state.social.settings)} />
      <Blocked />
      {meta.live && state.social.staff ? <section><h2>Safety team</h2><Link className="button button-outline" href="/desk">Open the safety desk</Link></section> : null}
      {meta.live ? <Account /> : null}
    </div>
  );
}

function headline(state: State): string {
  const total = totalOutings(state);
  if (total === 0) return "Your journey starts with one thing you enjoy";
  return total === 1 ? "You’ve made a start" : `You’ve been out ${total} times`;
}

const OPEN_MONTHS = 2;
const monthName = new Intl.DateTimeFormat("en-IN", { month: "long", year: "numeric", timeZone: "UTC" });

function Been() {
  const { state } = useFamilr();
  const people = connections(state);
  const months = new Map<string, Keepsake[]>();
  for (const item of keepsakes(state)) months.set(item.date.slice(0, 7), [...(months.get(item.date.slice(0, 7)) ?? []), item]);
  const cards = (items: Keepsake[]) => <ul className="keepsakes">{items.map((item) => <PastCard key={item.key} item={item} />)}</ul>;
  return (
    <>
      <section>
        <h2>Where you’ve been</h2>
        {months.size ? [...months].map(([month, items], index) => {
          const name = monthName.format(new Date(`${month}-01T00:00:00Z`));
          return index < OPEN_MONTHS ? <div key={month} className="month"><h3>{name}</h3>{cards(items)}</div> : <details key={month} className="more month"><summary>Show {name} ({items.length})</summary>{cards(items)}</details>;
        }) : <p>Nothing yet. Going somewhere alone counts just as much. <Link href="/explore">Find a place to start</Link></p>}
      </section>
      {months.size ? (
        <section className="panel">
          <div className="two-up">
            <TimesOut state={state} />
            {people.length ? <div className="dash-part"><h3>{people.length === 1 ? "1 connection" : `${people.length} connections`}</h3><Avatars people={people} max={10} /><Link className="text-link" href="/circles">See who you’ve met</Link></div> : null}
          </div>
        </section>
      ) : null}
    </>
  );
}

function SoFar() {
  const { state } = useFamilr();
  const { awards } = state.social;
  const xp = awards.reduce((total, award) => total + award.xp, 0);
  const credits = usableCredits(state);
  return (
    <section>
      <h2>How far you’ve come</h2>
      <p><strong>{xp} experience points.</strong> They’re yours to keep, and nobody else sees them.</p>
      {awards.length ? (
        <details className="more">
          <summary>What they’re for</summary>
          <ul className="simple-list">
            {[...awards].sort((a, b) => b.on.localeCompare(a.on)).slice(0, RECENT).map((award) => (
              <li key={award.id}>{WHAT[award.kind]} <span className="muted">{formatShortDate(award.on)}{award.xp ? `, ${award.xp} points` : ""}{award.credits ? `, ${award.credits} credits` : ""}</span></li>
            ))}
          </ul>
        </details>
      ) : null}
      <Link className="text-link" href="/rewards">{credits ? `You have ${credits} credits to use` : "How credits work"}</Link>
    </section>
  );
}

function Helped() {
  const { state } = useFamilr();
  const count = contributions(state.social);
  const hosted = attendedPlans(state).filter((plan) => plan.hostId === "you").length;
  return (
    <section>
      <h2>{count ? `You’ve made a difference ${times(count)}` : "Ways to help, whenever you like"}</h2>
      {count ? <p>{hosted ? `You’ve hosted ${times(hosted)}. ` : ""}Hosting, answering and being a buddy all count the same.</p> : <p>There’s no need to. If you’d enjoy it, an answer to one question is a good size.</p>}
      <div className="links">
        <Link href="/community">Answer a question</Link>
        <Link href="/buddy">Be a City Buddy</Link>
        <Link href="/create">Host something</Link>
        <Link href="/creator">Teach what you know</Link>
      </div>
    </section>
  );
}

function Routine() {
  return (
    <section>
      <h2>Your routine</h2>
      <p>See what’s worth repeating, or fit your week to something new.</p>
      <div className="links">
        <Link href="/ask?help=again">What’s worth doing again?</Link>
        <Link href="/ask?help=change">My week has changed</Link>
      </div>
    </section>
  );
}

const CHALLENGE_SCENES: Record<ChallengeId, SceneName> = { regular: "lake-lotus", together: "coffee-friends", helpful: "buddy" };

function Challenge() {
  const { state, actions } = useFamilr();
  const { challenge, challengeOn } = state.social.settings;
  const progress = challengeProgress(state);
  if (challenge && progress && challengeOn) {
    const done = progress.done >= progress.goal;
    return (
      <section className="panel panel-butter">
        <h2>{done ? `Done: ${lower(CHALLENGES[challenge].title)}` : CHALLENGES[challenge].title}</h2>
        <label htmlFor="challenge">{CHALLENGES[challenge].detail} {progress.done} of {progress.goal} so far.</label>
        <progress id="challenge" value={progress.done} max={progress.goal} />
        {done ? null : <p>It runs to {formatShortDate(addDays(challengeOn, 30))}. Nothing happens if you don’t finish.</p>}
        <button type="button" className="button button-outline" onClick={() => actions.run({ type: "take-challenge", challenge: null }, { success: "It’s gone from your page." })}>{done ? "Clear it" : "Stop this one"}</button>
      </section>
    );
  }
  return (
    <section>
      <h2>Want something to aim for?</h2>
      <p>It’s just for you, for one month.</p>
      <ul className="cards">
        {(Object.keys(CHALLENGES) as ChallengeId[]).map((id) => (
          <li key={id} className="community-row">
            <Scene name={CHALLENGE_SCENES[id]} sizes="9rem" />
            <div>
            <h3>{CHALLENGES[id].title}</h3>
            <p>{CHALLENGES[id].detail}</p>
            <button type="button" className="button button-outline" aria-label={`Try “${CHALLENGES[id].title}”`} onClick={() => actions.run({ type: "take-challenge", challenge: id }, { success: "It’s on your page." })}>Try this</button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
const lower = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);

function Notes() {
  const { state } = useFamilr();
  const { notes } = state.social;
  if (!notes.length) return null;
  return (
    <section>
      <h2>What people told you</h2>
      <ul className="postcards">
        {[...notes].sort((a, b) => b.at.localeCompare(a.at)).map((note) => (
          <li key={note.id} data-kind={note.kind}>
            <p className="body">{note.body}</p>
            <p className="muted">{note.kind === "appreciation" ? `Thank you from ${note.from}` : "Private feedback for you as the host"}, {note.planTitle}, {formatWhen(note.at)}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Absences and warnings, always with a way to answer them */
function Fairness() {
  const { state, actions } = useFamilr();
  const { absences, standings } = state.social;
  return (
    <>
      {absences.map((planId) => (
        <section key={planId} className="panel">
          <h2>The host says you didn’t make it to {findPlan(state, planId)?.title ?? "a plan"}</h2>
          <p>That happens. If you were there, tell us and we’ll remove it. Three in 90 days leads to a reminder.</p>
          <button type="button" className="button button-outline" onClick={() => actions.run({ type: "dispute-absence", planId }, { success: "Thanks. It no longer counts." })}>I was there</button>
        </section>
      ))}
      {standings.map((standing) => <StandingPanel key={standing.id} standing={standing} />)}
    </>
  );
}

const APPEAL: Record<Exclude<Standing["appeal"], "none">, string> = {
  open: "The safety team is looking at this again.",
  upheld: "We looked again and kept the decision.",
  lifted: "We looked again and took this back. It no longer counts.",
};

function StandingPanel({ standing }: { standing: Standing }) {
  const { actions } = useFamilr();
  const [text, setText] = useState("");
  return (
    <section className="panel">
      <h2>{standing.level === "pause" ? `You can’t join, host or post until ${standing.until ? formatWhen(standing.until) : "we’ve looked at this"}` : "A reminder from the safety team"}</h2>
      <p>{standing.reason}</p>
      {standing.appeal === "none" ? (
        <details className="more">
          <summary>I don’t think this is right</summary>
          <form onSubmit={(event) => { event.preventDefault(); actions.run({ type: "appeal", id: standing.id, text }, { success: "Your appeal is with the team." }); }}>
            <WordsField label="What happened, from your side" value={text} max={1000} onValue={setText} hint="You can appeal once." />
            <button className="button" type="submit">Send appeal</button>
          </form>
        </details>
      ) : <p className="status">{APPEAL[standing.appeal]}</p>}
    </section>
  );
}

function Preferences() {
  const { state, actions } = useFamilr();
  const { settings } = state.social;
  const [about, setAbout] = useState(settings.about);
  const [suggestions, setSuggestions] = useState(settings.suggestions);
  const [motivation, setMotivation] = useState(settings.motivation);
  return (
    <section>
      <h2>What suits you</h2>
      <form className="stack" onSubmit={(event) => { event.preventDefault(); actions.run({ type: "save-settings", about, suggestions, motivation }, { success: "Saved." }); }}>
        <TextField label="A line about you (optional)" path="about" value={about} maxLength={80} onValue={setAbout} hint="People you share a plan with see this beside your first name." />
        <SelectField label="What keeps you going" value={motivation} options={MOTIVATIONS} onChange={(value) => value && setMotivation(value)} hint="This changes what comes first on this page." />
        <CheckField checked={suggestions} onChange={setSuggestions}>Suggest things for my week on Home</CheckField>
        <div className="actions"><button className="button button-outline" type="submit">Save</button></div>
      </form>
    </section>
  );
}

function Blocked() {
  const { state, actions } = useFamilr();
  const { blocked } = state.social;
  if (!blocked.length) return null;
  return (
    <section>
      <h2>People you’ve blocked</h2>
      <ul className="simple-list">
        {blocked.map((person) => (
          <li key={person.id}>{person.name} <button type="button" className="button button-quiet" aria-label={`Unblock ${person.name}`} onClick={() => actions.run({ type: "unblock", personId: person.id }, { success: `${person.name} is unblocked.` })}>Unblock</button></li>
        ))}
      </ul>
    </section>
  );
}
