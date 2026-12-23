"use client";

import Link from "next/link";
import { CheckCircleIcon } from "@phosphor-icons/react/dist/ssr/CheckCircle";
import { HourglassMediumIcon } from "@phosphor-icons/react/dist/ssr/HourglassMedium";
import { PersonSimpleWalkIcon } from "@phosphor-icons/react/dist/ssr/PersonSimpleWalk";
import { SunHorizonIcon } from "@phosphor-icons/react/dist/ssr/SunHorizon";
import { XCircleIcon } from "@phosphor-icons/react/dist/ssr/XCircle";
import { VENUE_STATUS } from "@/lib/domain/details";
import { repeatHref } from "@/lib/domain/repeat";
import { dayStatus, dayText } from "@/lib/domain/opening";
import type { Ahead, Keepsake } from "@/lib/domain/progress";
import { attended, peopleAt } from "@/lib/domain/selectors";
import { openThreads } from "@/lib/domain/social";
import { formatRange, formatShortDate } from "@/lib/domain/time";
import { LOCALITIES } from "@/lib/domain/types";
import { sceneFor } from "@/lib/scenes";
import { Avatars } from "./avatar";
import { useFamilr } from "./familr-provider";
import { costText } from "./previews";
import { Scene } from "./scene";

const STATUS: Record<Ahead["status"], { text: string; Icon: typeof CheckCircleIcon }> = {
  confirmed: { text: "You’re going", Icon: CheckCircleIcon },
  attended: { text: "You’re going", Icon: CheckCircleIcon },
  waitlisted: { text: "On the waitlist, not confirmed", Icon: HourglassMediumIcon },
  offered: { text: "A place opened. Confirm it to go", Icon: SunHorizonIcon },
  alone: { text: "On your own", Icon: PersonSimpleWalkIcon },
  cancelled: { text: "Cancelled by the host", Icon: XCircleIcon },
};
const names = new Intl.ListFormat("en-IN");
const day = (date: string, options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-IN", { ...options, timeZone: "UTC" }).format(new Date(`${date}T00:00:00Z`));

function Status({ item }: { item: Ahead }) {
  const { text, Icon } = item.plan?.hostId === "you" && item.status === "confirmed" ? { ...STATUS.confirmed, text: "You’re hosting" } : STATUS[item.status];
  return <p className="going" data-status={item.status}><Icon size={20} weight="fill" aria-hidden="true" />{text}</p>;
}

/** The date stands on the picture, like a page from a calendar. The words beside it say it in full. */
const DateTab = ({ date }: { date: string }) => <span className="date-tab" aria-hidden="true"><span>{day(date, { weekday: "short" })}</span><strong>{day(date, { day: "numeric" })}</strong></span>;

function When({ item: { plan, outing, date } }: { item: Ahead }) {
  const { state } = useFamilr();
  if (outing) return <p>{formatShortDate(date)}, best {formatRange(outing.bestFrom, outing.bestTo)}<br />{LOCALITIES[outing.locality]}{dayStatus(outing, date).status === "closed" ? <span className="over-budget"><br />{dayText(outing, date)} Choose another day.</span> : null}</p>;
  const [first, ...rest] = plan!.stages;
  return (
    <p>
      {formatShortDate(first.date)}, {formatRange(first.start, first.end)}<br />{first.venue}{first.venueStatus ? <span className="muted"><br />{VENUE_STATUS[first.venueStatus]}</span> : null}
      {rest.map((stage) => {
        const mine = state.stages[stage.id];
        return mine && mine !== "cancelled" ? <span key={stage.id}><br />Then {stage.title.toLowerCase()}, {formatRange(stage.start, stage.end)}{mine === "waitlisted" ? " (waitlist)" : mine === "offered" ? " (a place opened)" : ""}</span> : null;
      })}
    </p>
  );
}

export function NextCard({ item }: { item: Ahead }) {
  const { state } = useFamilr();
  const { plan, outing } = item;
  const { id, title } = (plan ?? outing)!;
  const people = plan && item.status === "confirmed" ? peopleAt(state, plan) : [];
  const talk = plan && openThreads(state).some(({ key }) => key === `plan-${plan.id}`);
  const shown = people.slice(0, people.length > 3 ? 2 : 3).map(({ name }) => name);
  return (
    <article className="next-card" id={`day-${item.date}`}>
      <div className="picture"><Scene name={sceneFor((plan ?? outing)!)} sizes="(min-width: 1024px) 24rem, 100vw" priority /><DateTab date={item.date} /></div>
      <div className="next-words">
        <Status item={item} />
        <h3><Link href={`/plans/${id}`}>{title}</Link></h3>
        <When item={item} />
        {people.length ? <p className="with"><Avatars people={people} max={4} />With {names.format(people.length > shown.length ? [...shown, `${people.length - shown.length} others`] : shown)}</p> : null}
        <p className="muted">{costText((plan ? plan.stages[0] : outing!).cost)}</p>
        {talk ? <Link className="button button-outline" href={`/talk/plan-${id}`}>Message the group</Link> : null}
      </div>
    </article>
  );
}

export function AheadCard({ item, id: anchor }: { item: Ahead; id?: string }) {
  const { actions } = useFamilr();
  const { plan, outing, date } = item;
  const { id, title } = (plan ?? outing)!;
  return (
    <li className="trip-card" id={anchor}>
      <div className="picture"><Scene name={sceneFor((plan ?? outing)!)} sizes="(min-width: 768px) 24rem, 12rem" /><DateTab date={date} /></div>
      <div className="trip-words">
        <Status item={item} />
        <h3><Link href={`/plans/${id}`}>{title}</Link></h3>
        <When item={item} />
        {outing ? <button type="button" className="button button-quiet" aria-label={`Take ${title} off your week`} onClick={() => actions.run({ type: "unplan-outing", outingId: outing.id, date }, { success: "It’s off your week." })}>Take it off</button> : null}
      </div>
    </li>
  );
}

/** A keepsake: the picture in full colour, the day stamped in familr’s arch, and one thing worth remembering */
export function PastCard({ item }: { item: Keepsake }) {
  const { state } = useFamilr();
  const { plan, outing, date, fact, quote, times } = item;
  const { id, title } = (plan ?? outing)!;
  return (
    <li className="keepsake">
      <div className="picture">
        <Scene name={sceneFor((plan ?? outing)!)} sizes="(min-width: 768px) 24rem, 18rem" />
        <span className="stamp" aria-hidden="true"><strong>{day(date, { day: "numeric" })}</strong><span>{day(date, { month: "short" })}</span></span>
      </div>
      <div className="keepsake-words">
        <h3><Link href={`/plans/${id}`}>{title}</Link></h3>
        <p className="fact">{fact}</p>
        {times > 1 ? <span className="visit-suns" aria-hidden="true">{Array.from({ length: Math.min(times, 12) }, (_, index) => <i key={index} />)}</span> : null}
        {quote ? <blockquote>“{quote.body}” <cite>{quote.from}</cite></blockquote> : null}
        <p className="muted">{times > 1 ? "Last on " : ""}{formatShortDate(date)}{plan && plan.hostId !== "you" ? `, ${LOCALITIES[plan.locality]}` : ""}</p>
        {plan && attended(state, plan) ? <Link className="again" href={repeatHref(state, plan)} aria-label={`Do ${title} again`}>Do it again</Link> : outing ? <Link className="again" href={`/plans/${id}`} aria-label={`Go to ${title} again`}>Go again</Link> : null}
      </div>
    </li>
  );
}
