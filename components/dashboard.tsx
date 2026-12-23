"use client";

import Link from "next/link";
import { useId } from "react";
import { hostedCount, milestones, nextDays, timesOut, type Ahead } from "@/lib/domain/progress";
import { connections } from "@/lib/domain/selectors";
import { contributions } from "@/lib/domain/social";
import { formatDate } from "@/lib/domain/time";
import { INTERESTS, type State } from "@/lib/domain/types";
import { Avatars } from "./avatar";
import { useFamilr } from "./familr-provider";
import { Scene } from "./scene";

const plural = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;
const weekday = new Intl.DateTimeFormat("en-IN", { weekday: "short", timeZone: "UTC" });

/** Someone’s own time here at a glance. Parts with nothing to show stay out. */
export function Dashboard({ onDay }: { onDay: () => void }) {
  const { state } = useFamilr();
  const days = nextDays(state);
  const busy = days.some(({ items }) => items.length);
  const mix = timesOut(state);
  const people = connections(state);
  const circles = state.social.circles.filter(({ status }) => status === "joined");
  const helped = contributions(state.social);
  if (!busy && !mix.length && !people.length && !circles.length && !helped) {
    return (
      <section className="dashboard" aria-labelledby="dashboard">
        <div className="dash-start">
          <Scene name="games-night" sizes="(min-width: 768px) 30rem, 100vw" />
          <div className="dash-start-words">
            <h2 id="dashboard">Your Bengaluru starts here</h2>
            <p>Your plans, the people you meet and the places you return to will collect here. Only you can see it.</p>
            <Link className="button button-outline" href="/explore">Find something to join</Link>
            <Link className="text-link" href="/journey">See your journey</Link>
          </div>
        </div>
      </section>
    );
  }
  return (
    <section className="dashboard" aria-labelledby="dashboard">
      <header><h2 id="dashboard">Your Bengaluru so far</h2><p className="muted">Only you can see this.</p></header>
      <div className="dash-grid">
        {busy ? <Fortnight days={days} onDay={onDay} /> : null}
        {people.length || circles.length || helped ? (
          <div className="dash-part dash-people">
            <h3>{people.length ? plural(people.length, "connection") : "The people part"}</h3>
            {people.length ? <Link className="dash-link" href="/circles" aria-label="See your connections"><Avatars people={people} max={7} /></Link> : null}
            {circles.length ? <p className="tally"><Rings count={circles.length} />{plural(circles.length, "circle")} you’re part of</p> : null}
            {helped ? <p className="tally"><Flowers count={helped} />You’ve helped {helped === 1 ? "once" : helped === 2 ? "twice" : `${helped} times`}</p> : null}
            <Link className="text-link" href="/circles">Open Circles</Link>
          </div>
        ) : null}
        <div className="dash-part dash-path"><MilestonePath state={state} /><Link className="text-link" href="/journey">See your journey</Link></div>
        {mix.length ? <div className="dash-part dash-mix"><TimesOut state={state} /></div> : null}
      </div>
    </section>
  );
}

const MARK: Record<Ahead["status"], string> = { confirmed: "with", attended: "with", offered: "maybe", waitlisted: "maybe", alone: "alone", cancelled: "" };

function Fortnight({ days, onDay }: { days: ReturnType<typeof nextDays>; onDay: () => void }) {
  const total = days.reduce((sum, { items }) => sum + items.length, 0);
  const kinds = new Set(days.flatMap(({ items }) => items.map(({ status }) => MARK[status])));
  return (
    <div className="dash-part dash-days">
      <h3>{plural(total, "thing")} in the next two weeks</h3>
      <ol className="fortnight">
        {days.map(({ date, items }, index) => {
          const inside = (
            <>
              <span className="fortnight-name">{index === 0 ? "Today" : weekday.format(new Date(`${date}T00:00:00Z`))}</span>
              <span className="fortnight-day">{Number(date.slice(8))}</span>
              <span className="marks" aria-hidden="true">{items.slice(0, 3).map((item) => <i key={item.key} data-mark={MARK[item.status]} />)}</span>
            </>
          );
          const first = items[0];
          return (
            <li key={date} data-busy={Boolean(first)}>
              {items.length > 1 ? <a href={`#day-${date}`} onClick={onDay} aria-label={`${formatDate(date)}, ${plural(items.length, "thing")} planned`}>{inside}</a> : first ? <Link href={`/plans/${(first.plan ?? first.outing)!.id}`} aria-label={`${formatDate(date)}, ${plural(items.length, "thing")} planned`}>{inside}</Link> : <span>{inside}</span>}
            </li>
          );
        })}
      </ol>
      <p className="key muted">
        {kinds.has("with") ? <span><i data-mark="with" />With others</span> : null}
        {kinds.has("alone") ? <span><i data-mark="alone" />On your own</span> : null}
        {kinds.has("maybe") ? <span><i data-mark="maybe" />Not confirmed yet</span> : null}
      </p>
    </div>
  );
}

/** Milestones as doorways along a path. Reached ones have the sun in them. */
export function MilestonePath({ state, heading = true }: { state: State; heading?: boolean }) {
  const { done, next, steps } = milestones(state);
  const hosted = hostedCount(state);
  const id = useId();
  const title = done ? `${plural(done, "plan")} joined with other people` : "Your first arch is one shared plan away";
  return (
    <div className="path-block">
      {heading ? <h3>{title}</h3> : <p className="path-title">{title}</p>}
      <div className="arches" aria-hidden="true">
        {steps.map(({ goal, reached }, index) => (
          <div key={goal} className="arch-step" data-reached={reached} data-next={goal === next}>
            <svg viewBox="0 0 60 72" focusable="false">
              {reached ? (
                <>
                  <clipPath id={`${id}-${index}`}><path d="M9 72V31a21 21 0 0 1 42 0v41Z" /></clipPath>
                  <path d="M0 72V30a30 30 0 0 1 60 0v42Z" fill="#B95335" />
                  <g clipPath={`url(#${id}-${index})`}><path d="M0 0h60v72H0Z" fill="#F5E6B8" /><circle cx="30" cy="34" r="10" fill="#E99B3C" /><path d="M0 52q16-10 32-4t30-4v30H0Z" fill="#6E8F63" /><path d="M24 72q2-12 10-20l6 0q-2 10 2 20Z" fill="#FFFDF9" /></g>
                </>
              ) : <path d="M3 70V31a27 27 0 0 1 54 0v39Z" fill="#FFFDF9" stroke="#787B71" strokeWidth="3" strokeDasharray="5 5" />}
            </svg>
            <span>{goal}</span>
          </div>
        ))}
      </div>
      <p className="muted">
        {done === 0 ? "Going alone counts on your journey too." : next ? `The next arch is at ${next}, whenever you get there.` : "You’ve been through every arch."}
        {hosted ? ` You’ve also hosted ${hosted === 1 ? "once" : hosted === 2 ? "twice" : `${hosted} times`}.` : ""}
      </p>
    </div>
  );
}

const MOST_DOTS = 24;
export function TimesOut({ state }: { state: State }) {
  const mix = timesOut(state);
  if (!mix.length) return null;
  return (
    <div className="times">
      <h3>What you’ve been doing</h3>
      <ul>
        {mix.map(({ interest, together, alone }) => (
          <li key={interest}>
            <span className="times-name">{INTERESTS[interest]}</span>
            <span className="dots" aria-hidden="true">
              {Array.from({ length: Math.min(MOST_DOTS, together) }, (_, index) => <i key={`t${index}`} data-mark="with" />)}
              {Array.from({ length: Math.min(MOST_DOTS, alone) }, (_, index) => <i key={`a${index}`} data-mark="alone" />)}
            </span>
            <span className="times-count">{together + alone}<span className="visually-hidden"> times, {together} with others and {alone} on your own</span></span>
          </li>
        ))}
      </ul>
      <p className="key muted" aria-hidden="true"><span><i data-mark="with" />With others</span><span><i data-mark="alone" />On your own</span></p>
    </div>
  );
}

const Rings = ({ count }: { count: number }) => {
  const shown = Math.min(count, 4);
  return <svg className="glyph" width={28 + (shown - 1) * 16} height="28" aria-hidden="true">{Array.from({ length: shown }, (_, i) => <circle key={i} cx={14 + i * 16} cy="14" r="11" fill="none" stroke={["#315C4C", "#B95335", "#5A4668", "#8A5B1E"][i]} strokeWidth="3" />)}</svg>;
};
const Flowers = ({ count }: { count: number }) => (
  <svg className="glyph" width={Math.min(count, 6) * 22} height="28" aria-hidden="true">
    {Array.from({ length: Math.min(count, 6) }, (_, i) => (
      <g key={i} transform={`translate(${11 + i * 22} ${i % 2 ? 11 : 14})`}>{[0, 72, 144, 216, 288].map((turn) => <ellipse key={turn} cx="0" cy="-5.5" rx="3.6" ry="5.5" fill={["#B95335", "#C2487A", "#5A4668"][i % 3]} transform={`rotate(${turn})`} />)}<circle r="2.8" fill="#F2B85E" /></g>
    ))}
  </svg>
);
