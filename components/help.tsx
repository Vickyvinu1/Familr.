"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { AiMode } from "@/lib/ai/openai";
import { HELP_FIRST, needsHelp } from "@/lib/domain/companion";
import {
  againBrief, arrange, changeBrief, changesIn, changeText, dayBrief, dayIn, fitBrief, fitting, fixedOn, habits, ownHelp, peopleBrief, realChanges, startBrief, TRAVEL_NOTE,
  type Brief, type Changes, type Choice, type Help, type HelpKind, type Option,
} from "@/lib/domain/help";
import { addDays, formatDate, formatRange, formatShortDate, nextWeekday, weekdayOf } from "@/lib/domain/time";
import { LOCALITIES, type Outing, type Plan, type State } from "@/lib/domain/types";
import { keepDraft } from "@/lib/drafts";
import { getClient } from "@/lib/live/client";
import type { SceneName } from "@/lib/scenes";
import { useFamilr } from "./familr-provider";
import { SelectField, WordsField } from "./fields";

export type AskedKind = Exclude<HelpKind, "fit">;
type Words = { tile: string; scene: SceneName; title: string; about: string; button: string; sent: string; field?: string };

/** The parts of the assistant someone can go straight to */
export const HELP: Record<AskedKind, Words> = {
  day: {
    tile: "Plan a day for me", scene: "lake-morning", title: "Plan a day around what you already have", about: "Pick a day. Whatever you’ve said yes to stays where it is.",
    button: "Plan this day", field: "Anything to keep in mind? (optional)", sent: "what you write, that day’s plans and your choices",
  },
  again: {
    tile: "What’s worth doing again?", scene: "coffee-friends", title: "Turn something you’ve done into a habit", about: "I’ll look at where you’ve been and how often.",
    button: "Suggest what to repeat", sent: "where you’ve been, how often and your choices",
  },
  people: {
    tile: "Who could I catch up with?", scene: "circles", title: "Get back in touch with someone", about: "Only people where you’ve both said you’d meet again. Nothing is sent to anyone until you send it.",
    button: "Suggest who to message", sent: "what you’ve been to together",
  },
  start: {
    tile: "What could I start here?", scene: "create", title: "Find an activity people want", about: "This looks at what people asked for and what’s already planned. It uses totals only.",
    button: "Show me what’s wanted", sent: "the totals people asked for and how often you’ve hosted",
  },
  change: {
    tile: "My week has changed", scene: "old-street", title: "Fit your routine to a change", about: "A new area, new hours, a smaller budget, or more or less company.",
    button: "Adapt my routine", field: "What’s different now?", sent: "what you write, your routine here and your choices",
  },
};

function Sent({ mode, what, onSignIn }: { mode: AiMode; what: string; onSignIn?: () => void }) {
  if (onSignIn) {
    return (
      <div className="panel">
        <p>Sign in and an AI helps with this. Until then it uses rules, and stays on this page.</p>
        <div className="actions"><button className="button button-outline" type="button" onClick={onSignIn}>Sign in to use the AI</button></div>
      </div>
    );
  }
  if (mode === "off") return <p className="hint">This uses rules, not AI, and stays on this page.</p>;
  return <p className="hint">This sends {what} to OpenAI, without anyone’s name. familr doesn’t keep it. Leave out anything private. <Link href="/privacy">How we use your data</Link></p>;
}

async function askAi({ kind, about, options }: Brief, words: string, tastes: string[]): Promise<Help | "call"> {
  const token = (await (await getClient()).auth.getSession()).data.session?.access_token;
  const response = await fetch("/api/help", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({
      kind, words, tastes, about: about.map((line) => line.slice(0, 700)),
      // A person’s name never leaves the device
      options: options.map(({ id, title, shareTitle, facts }) => ({ id, title: shareTitle ? title.slice(0, 120) : "", facts: facts.slice(0, 700) })),
    }),
  });
  if (!response.ok) throw new Error();
  const answer: Help & { call?: boolean } = await response.json();
  return answer.call ? "call" : answer;
}

type Answer = Help & { brief: Brief; ai: boolean; date?: string; call?: boolean };

const briefFor = (state: State, kind: AskedKind, date: string, words: string, changes: Changes): Brief =>
  kind === "day" ? dayBrief(state, date, words) : kind === "again" ? againBrief(state) : kind === "people" ? peopleBrief(state) : kind === "start" ? startBrief(state) : changeBrief(state, changes);

/** The rules’ own answer, and what the AI’s answer falls back to */
function ownAnswer(state: State, kind: AskedKind, date: string, words: string): Answer {
  const changes = kind === "change" ? realChanges(state, changesIn(words)) : {};
  const brief = briefFor(state, kind, date, words, changes);
  const help = ownHelp(brief, changes);
  // Nothing understood, so nothing to suggest yet
  if (kind === "change" && !Object.keys(changes).length) return { ...help, reply: brief.reply, picks: [], brief, ai: false };
  return { ...help, brief, ai: false, date };
}

async function aiAnswer(state: State, kind: AskedKind, date: string, words: string): Promise<Answer> {
  const own = briefFor(state, kind, date, words, {});
  if (!own.options.length) return ownAnswer(state, kind, date, words);
  const help = await askAi(own, words, state.tastes);
  if (help === "call") return { reply: HELP_FIRST, picks: [], changes: {}, brief: own, ai: false, call: true };
  // Whatever it chose has to hold up against the same rules as everything else
  const changes = realChanges(state, help.changes);
  const allowed = kind === "change" ? new Set(fitting(state, changes, help.picks.map(({ id }) => id))) : kind === "day" ? new Set(arrange(state, date, own, help.picks.map(({ id }) => id)).map(({ id }) => id)) : null;
  const picks = help.picks.filter(({ id }) => !allowed || allowed.has(id));
  if (help.picks.length && !picks.length) throw new Error();
  return { ...help, picks, changes, brief: own, ai: true, date };
}

export function HelpForm({ kind, ai, words: first = "", onBack }: { kind: AskedKind; ai: AiMode; words?: string; onBack: () => void }) {
  const { state, actions, meta } = useFamilr();
  const [words, setWords] = useState(first);
  const [date, setDate] = useState(() => dayIn(first, state.today) ?? (weekdayOf(state.today) === 6 ? state.today : nextWeekday(state.today, 6)));
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [busy, setBusy] = useState(false);
  const top = useRef<HTMLHeadingElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { top.current?.focus({ preventScroll: true }); top.current?.scrollIntoView({ block: "start" }); }, []);
  useEffect(() => {
    if (!answer) return;
    heading.current?.focus({ preventScroll: true });
    heading.current?.scrollIntoView({ block: "start" });
  }, [answer]);
  const mode = meta.live && state.member ? ai : "off";
  const text = HELP[kind];

  async function go() {
    if (busy || (kind === "change" && !words.trim())) return;
    if (needsHelp(words)) return setAnswer({ reply: HELP_FIRST, picks: [], changes: {}, brief: briefFor(state, kind, date, "", {}), ai: false, call: true });
    if (mode === "off") return setAnswer(ownAnswer(state, kind, date, words));
    setBusy(true);
    setAnswer(await aiAnswer(state, kind, date, words).catch(() => ownAnswer(state, kind, date, words)));
    setBusy(false);
  }

  return (
    <section className="help">
      <h2 ref={top} tabIndex={-1}>{text.title}</h2>
      <p>{text.about}</p>
      <form className="stack" onSubmit={(event) => { event.preventDefault(); void go(); }}>
        {kind === "day" ? <SelectField label="Which day" value={date} options={Object.fromEntries(Array.from({ length: 7 }, (_, index) => { const each = addDays(state.today, index); return [each, index === 0 ? `Today, ${formatShortDate(each)}` : formatDate(each)]; }))} onChange={(value) => value && setDate(value)} /> : null}
        {text.field ? <WordsField label={text.field} value={words} max={500} rows={2} onValue={setWords} /> : null}
        <div className="actions">
          <button className="button" type="submit" aria-disabled={busy}>{busy ? "Thinking it through…" : text.button}</button>
          {busy ? null : <button className="button button-quiet" type="button" onClick={onBack}>Ask something else</button>}
        </div>
        <Sent mode={mode} what={text.sent} onSignIn={meta.live && !state.member && ai === "on" ? actions.signIn : undefined} />
      </form>
      <div className="help-answer" aria-live="polite" aria-busy={busy}>
        {answer && !busy ? (
          <>
            <h3 ref={heading} tabIndex={-1}>{answer.call ? "Please talk to someone" : answer.date && kind === "day" ? formatDate(answer.date) : "Here’s a thought"}</h3>
            <p>{answer.reply}</p>
            {answer.call ? null : kind === "day" ? <DayPlan answer={answer} /> : kind === "change" ? <Adapted answer={answer} /> : <Choices answer={answer} />}
            {!answer.ai && mode !== "off" && !answer.call && answer.brief.options.length ? <p className="hint">The AI isn’t answering right now, so this comes from familr’s own rules.</p> : null}
            {answer.ai ? <p className="hint">Suggested by AI. Check the details on each page before you go.</p> : null}
          </>
        ) : null}
      </div>
    </section>
  );
}

const choicesOf = ({ brief, picks }: Answer) => picks.flatMap((pick) => { const option = brief.options.find(({ id }) => id === pick.id); return option ? [{ option, pick }] : []; });

function Reasons({ pick, facts }: { pick?: Choice; facts: string }) {
  return (
    <>
      {pick?.why ? <p>{pick.why}</p> : null}
      {pick?.weigh ? <p>Worth weighing up: {pick.weigh}</p> : null}
      <p className="muted">{facts}</p>
    </>
  );
}

function Act({ option }: { option: Option }) {
  const { actions } = useFamilr();
  const { act } = option;
  return act ? <button type="button" className="button button-outline" aria-label={`${act.label}: ${option.title}`} onClick={() => actions.run(act.command, { success: act.success })}>{act.label}</button> : null;
}

function Choices({ answer }: { answer: Answer }) {
  return (
    <ul className="cards">
      {choicesOf(answer).map(({ option, pick }) => {
        const words = pick.draft ?? option.draft;
        const message = words && !option.shareTitle ? `Hi ${option.title}. ${words}` : words;
        return (
          <li key={option.id}>
            <h4>{option.title}</h4>
            <Reasons pick={pick} facts={option.facts} />
            {message ? <p><span className="muted">{option.shareTitle ? "You could call it" : "You could write"}</span><br />“{message}”</p> : null}
            <div className="actions">
              <Act option={option} />
              <Link className={option.act ? "button button-quiet" : "button button-outline"} href={option.href} aria-label={`${option.link}: ${option.title}`} onClick={() => { if (option.draftFor && message) keepDraft(option.draftFor, message); }}>{option.link}</Link>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function DayPlan({ answer }: { answer: Answer }) {
  const { state } = useFamilr();
  const date = answer.date!;
  // Worked out again each time, so something just added moves to “already planned”
  const fixed = fixedOn(state, date);
  const added = arrange(state, date, answer.brief, answer.picks.map(({ id }) => id).filter((id) => !fixed.some(({ href }) => href === `/plans/${id}`)));
  const rows = [
    ...fixed.map((each) => ({ key: each.href + each.start, start: each.start, node: <><h4><Link href={each.href}>{each.title}</Link></h4><p className="muted">{each.certain ? "Already planned" : "Not confirmed yet"}. {LOCALITIES[each.locality]}{each.anyTime ? ". You chose the day, and this is a good time for it" : ""}.</p></>, end: each.end })),
    ...added.map((option) => ({
      key: option.id, start: option.slot.start, end: option.slot.end,
      node: <><h4>{option.title}</h4><Reasons pick={answer.picks.find(({ id }) => id === option.id)} facts={option.facts} /><div className="actions"><Act option={option} /><Link className={option.act ? "button button-quiet" : "button button-outline"} href={option.href} aria-label={`${option.link}: ${option.title}`}>{option.link}</Link></div></>,
    })),
  ].sort((a, b) => a.start.localeCompare(b.start));
  if (!rows.length) return null;
  return (
    <>
      <ol className="day-plan">{rows.map(({ key, start, end, node }) => <li key={key}><p className="day-time">{formatRange(start, end)}</p><div>{node}</div></li>)}</ol>
      <p className="hint">{TRAVEL_NOTE} Nothing is booked until you say so.</p>
    </>
  );
}

function Adapted({ answer }: { answer: Answer }) {
  const { state, actions } = useFamilr();
  const [saved, setSaved] = useState(false);
  const lines = changeText(answer.changes);
  const now = habits(state, answer.changes);
  const picks = choicesOf(answer);
  if (!lines.length) return <p>I didn’t catch what changed. Try something like “I’m moving to Whitefield” or “I work evenings now”.</p>;
  return (
    <>
      <div className="panel">
        <p><strong>What I understood</strong></p>
        <ul>{lines.map((line) => <li key={line}>{line}</li>)}</ul>
        {saved ? <p>Your choices are updated. Home and Explore use them from now on.</p> : (
          <div className="actions"><button type="button" className="button button-outline" onClick={() => { actions.run({ type: "set-preferences", preferences: { ...state.preferences, ...answer.changes } }); setSaved(true); }}>Use this from now on</button></div>
        )}
      </div>
      {now.length ? (
        <>
          <h4>What you do now</h4>
          <ul className="cards">{now.map(({ id, title, href, detail, keeps, reason }) => <li key={id}><p><Link href={href}>{title}</Link><br /><span className="muted">{detail}.</span> {keeps ? "Still works." : `May not suit you now. ${reason}`}</p></li>)}</ul>
          <p className="hint">Nothing is cancelled. Open one to change it.</p>
        </>
      ) : null}
      {picks.length ? <><h4>What could take its place</h4><Choices answer={answer} /></> : <p>Nothing on familr fits those choices yet. <Link href="/explore#ask-hosts">Tell hosts what you’d join</Link></p>}
    </>
  );
}

/** On a plan or a place: why it suits this person, in words */
export function WhyMe({ item, ai }: { item: Plan | Outing; ai: AiMode }) {
  const { state, meta } = useFamilr();
  const [step, setStep] = useState<"idle" | "busy" | "failed" | { reply: string; weigh: string }>("idle");
  if (!meta.live || !state.member || ai === "off") return null;
  const brief = fitBrief(state, item);
  async function go() {
    setStep("busy");
    const help = await askAi(brief, "", state.tastes).catch(() => null);
    setStep(help && help !== "call" ? { reply: help.reply, weigh: help.picks[0]?.weigh ?? "" } : "failed");
  }
  return (
    <div className="ai" aria-live="polite">
      {typeof step === "object" ? (
        <>
          <p>{step.reply}</p>
          {step.weigh ? <p>Worth weighing up: {step.weigh}</p> : null}
          <p className="hint">Written by AI from these details, your choices and where you’ve been. You decide.</p>
        </>
      ) : (
        <>
          <button type="button" className="button button-outline" aria-disabled={step === "busy"} onClick={() => { if (step !== "busy") void go(); }}>{step === "busy" ? "Thinking it through…" : "Why would this suit me?"}</button>
          <Sent mode={ai} what="these details, your choices, how often you’ve done things like this and the notes you agreed to keep" />
          {step === "failed" ? <p>We couldn’t get an explanation just now. The notes above still apply.</p> : null}
        </>
      )}
    </div>
  );
}
