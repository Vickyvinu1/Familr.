"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { AiMode } from "@/lib/ai/openai";
import { advise, candidates, needsHelp, type Advice, type Direction, type Turn } from "@/lib/domain/companion";
import { formatRupees } from "@/lib/domain/fit";
import { spendLimit } from "@/lib/domain/limits";
import { lookAround } from "@/lib/domain/nearby";
import { AREA_CENTRES, FIRST_AREA } from "@/lib/domain/places";
import { LOCALITIES } from "@/lib/domain/types";
import { helpFor } from "@/lib/domain/help";
import { getClient } from "@/lib/live/client";
import { loadPlaces } from "@/lib/maps/places";
import type { SceneName } from "@/lib/scenes";
import { useFamilr } from "./familr-provider";
import { WordsField } from "./fields";
import { HELP, HelpForm, type AskedKind } from "./help";
import { Loading } from "./loading";
import { PageHead, Scene } from "./scene";

const IDEAS: Array<[string, SceneName]> = [
  ["A quiet morning on my own", "lake-lotus"], ["I’d like to play badminton with people", "sports-hall"],
  ["Food that tastes like home, not expensive", "thali"], ["I need help finding my way around", "old-street"],
];

const HINTS: Record<AiMode, string> = {
  off: "This matches your words to what’s on familr. It isn’t AI, and what you write stays on this page.",
  on: "What you write goes to OpenAI, without your name. familr doesn’t keep it. Leave out anything private.",
};

/** Looked up on the device, so the AI never learns what’s on the map, and nobody is sent to an empty one */
async function onMap(directions: Direction[]): Promise<{ directions: Direction[]; counts: Record<string, string> }> {
  const counts: Record<string, string> = {};
  const places = directions.some(({ search }) => search) ? await loadPlaces().catch(() => null) : null;
  if (!places) return { directions, counts };
  const real = directions.filter(({ search, area }) => {
    if (!search) return true;
    const { found, wide } = lookAround(places, AREA_CENTRES[area ?? FIRST_AREA], { words: search });
    if (found.length) counts[search] = `${found.length} ${found.length === 1 ? "place" : "places"} ${wide ? "within 7 km of" : "around"} ${LOCALITIES[area ?? FIRST_AREA]}`;
    return found.length > 0;
  });
  return { directions: real, counts };
}

export function Companion({ ai, start = null }: { ai: AiMode; start?: AskedKind | null }) {
  const { state, actions, meta } = useFamilr();
  const [text, setText] = useState("");
  const [helping, setHelping] = useState<{ kind: AskedKind; words: string } | null>(start ? { kind: start, words: "" } : null);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [answer, setAnswer] = useState<(Advice & { ai: boolean; counts?: Record<string, string> }) | null>(null);
  const [busy, setBusy] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  // The answer opens below the form, often out of sight, so go to it
  useEffect(() => {
    if (!answer || busy) return;
    heading.current?.focus({ preventScroll: true });
    heading.current?.scrollIntoView({ block: "start" });
  }, [answer, busy]);
  if (!meta.ready) return <Loading />;
  const said = turns.filter(({ from }) => from === "member").map((turn) => turn.text).join(". ");
  const limit = spendLimit(said);
  const list = candidates(state, said);
  const mode = meta.live && state.member ? ai : "off";
  const canSignIn = meta.live && !state.member && ai === "on";
  const talking = turns.length > 0;
  if (helping) {
    return (
      <div className="page narrow">
        <PageHead scene="ask" title="What do you feel like doing?"><p className="lede">Say it in your own words. You’ll get a few things that are really here, and you decide.</p></PageHead>
        <HelpForm key={helping.kind} kind={helping.kind} words={helping.words} ai={ai} onBack={() => setHelping(null)} />
        <Tastes />
      </div>
    );
  }

  async function ask(next: Turn[]) {
    setTurns(next);
    setText("");
    const said = next.filter(({ from }) => from === "member").map((turn) => turn.text).join(". ");
    const own = () => setAnswer({ ...advise(state, said), ai: false });
    // Someone in danger gets a person’s number at once, and what they wrote goes nowhere
    if (mode === "off" || needsHelp(said)) return own();
    setBusy(true);
    try {
      const token = (await (await getClient()).auth.getSession()).data.session?.access_token;
      const response = await fetch("/api/companion", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ turns: next, tastes: state.tastes, candidates: candidates(state, said).slice(0, 60).map(({ id, title, facts }) => ({ id, title, facts: facts.slice(0, 600) })) }),
      });
      if (!response.ok) throw new Error();
      const advice: Advice = await response.json();
      const { directions, counts } = await onMap(advice.directions);
      // Everything it suggested came up empty
      if (advice.directions.length && !directions.length) throw new Error();
      setAnswer({ ...advice, directions, counts, ai: true });
    } catch {
      own();
    }
    setBusy(false);
  }
  /** A new wish starts afresh. Words typed under a question answer it. */
  const say = (words: string) => {
    if (!words.trim() || busy) return;
    const kind = talking || needsHelp(words) ? null : helpFor(words);
    if (kind) { setText(""); return setHelping({ kind, words: words.trim() }); }
    void ask(answer?.question ? [...turns, { from: "familr", text: answer.question.text }, { from: "member", text: words.trim() }] : [{ from: "member", text: words.trim() }]);
  };
  const restart = () => { setTurns([]); setAnswer(null); setText(""); };

  return (
    <div className="page narrow">
      <PageHead scene="ask" title="What do you feel like doing?">
        <p className="lede">Say it in your own words. You’ll get a few things that are really here, and you decide.</p>
      </PageHead>
      <form className="stack" onSubmit={(event) => { event.preventDefault(); say(text); }}>
        <WordsField label={answer?.question ? "Or answer in your own words" : "What you’re after"} value={text} max={500} rows={answer?.question ? 2 : 3} onValue={setText} />
        <div className="actions">
          <button className="button" type="submit" aria-disabled={busy}>{busy ? "Thinking it through…" : answer?.question ? "Send" : "Suggest something"}</button>
          {talking && !busy ? <button className="button button-quiet" type="button" onClick={restart}>Start again</button> : null}
        </div>
        {canSignIn ? (
          <div className="panel">
            <p>Sign in and an AI helps you work out what you’d enjoy. Until then, this matches your words to what’s on familr, and what you write stays on this page.</p>
            <div className="actions"><button className="button button-outline" type="button" onClick={actions.signIn}>Sign in to use the AI</button></div>
          </div>
        ) : <p className="hint">{HINTS[mode]} {mode === "off" ? null : <Link href="/privacy">How we use your data</Link>}</p>}
      </form>
      <section aria-live="polite" aria-busy={busy}>
        {talking ? <ul className="said" aria-label="What you’ve said">{turns.filter(({ from }) => from === "member").map((turn, index) => <li key={index}>{turn.text}</li>)}</ul> : null}
        {answer && !busy ? (
          <>
            <h2 ref={heading} tabIndex={-1}>{answer.question ? "One small question" : answer.directions.length ? "You could try" : "Here’s a thought"}</h2>
            <p>{answer.reply}</p>
            {answer.question ? (
              <div className="stack">
                <p><strong>{answer.question.text}</strong></p>
                <div className="actions">{answer.question.choices.map((choice) => <button key={choice} type="button" className="button button-outline" onClick={() => say(choice)}>{choice}</button>)}</div>
              </div>
            ) : null}
            <ul className="cards">{answer.directions.map((each) => <Way key={each.id ?? each.search} way={each} href={list.find(({ id }) => id === each.id)?.href} count={each.search ? answer.counts?.[each.search] : undefined} facts={answer.ai ? list.find(({ id }) => id === each.id)?.facts : undefined} />)}</ul>
            {!answer.ai && mode !== "off" && !needsHelp(turns.map((turn) => turn.text).join(". ")) ? <p className="hint">The AI isn’t answering right now, so this matches your words to what’s on familr.</p> : null}
            {limit !== null && answer.directions.length ? <p className="hint">Everything here that lists a price is {limit ? `${formatRupees(limit)} or less` : "free"}.{answer.directions.some(({ search }) => search) ? " The map doesn’t know prices, so check those first." : ""}</p> : null}
            {answer.ai && answer.taste ? <Remember key={answer.taste} note={answer.taste} /> : null}
            {answer.ai && answer.directions.length ? <p className="hint">Suggested by AI. Check the details on each page before you go.</p> : null}
          </>
        ) : !talking ? (
          <>
            <h2>Not sure how to start?</h2>
            <ul className="tiles">{IDEAS.map(([idea, scene]) => <li key={idea}><button type="button" className="tile" onClick={() => say(idea)}><Scene name={scene} sizes="(min-width: 768px) 16rem, 50vw" /><span>{idea}</span></button></li>)}</ul>
          </>
        ) : null}
      </section>
      {talking ? null : (
        <section>
          <h2>Or let me help with something bigger</h2>
          <ul className="tiles">{(Object.keys(HELP) as AskedKind[]).map((kind) => <li key={kind}><button type="button" className="tile" onClick={() => setHelping({ kind, words: "" })}><Scene name={HELP[kind].scene} sizes="(min-width: 768px) 16rem, 50vw" /><span>{HELP[kind].tile}</span></button></li>)}</ul>
        </section>
      )}
      <Tastes />
    </div>
  );
}

function Way({ way, href, facts, count }: { way: Direction; href?: string; facts?: string; count?: string }) {
  const map = way.search ? `/nearby?${new URLSearchParams({ ...(way.area ? { area: way.area } : {}), q: way.search })}` : null;
  return (
    <li>
      <h3>{href ? <Link href={href}>{way.title}</Link> : way.title}</h3>
      <p className={way.weigh ? undefined : "muted"}>{way.why}</p>
      {way.weigh ? <p>Worth weighing up: {way.weigh}</p> : null}
      {facts ? <p className="muted">{facts}</p> : null}
      {count ? <p className="muted">The map has {count}.</p> : null}
      {map ? <Link className="button button-outline" href={map}>Look for “{way.search}” on the map</Link> : null}
    </li>
  );
}

function Remember({ note }: { note: string }) {
  const { state, actions } = useFamilr();
  const [refused, setRefused] = useState(false);
  if (refused || state.tastes.includes(note)) return null;
  return (
    <div className="panel">
      <p>Shall I remember this for next time? <strong>“{note}”</strong></p>
      <div className="actions">
        <button type="button" className="button button-outline" onClick={() => actions.run({ type: "keep-taste", note }, { success: "I’ll remember that. You can remove it on this page." })}>Yes, remember it</button>
        <button type="button" className="button button-quiet" onClick={() => setRefused(true)}>No</button>
      </div>
    </div>
  );
}

function Tastes() {
  const { state, actions } = useFamilr();
  if (!state.tastes.length) return null;
  return (
    <details className="more-choices">
      <summary>What familr remembers about your taste ({state.tastes.length})</summary>
      <p className="hint">You agreed to each of these. Only you see them, and they go with your next question.</p>
      <ul className="simple-list">{state.tastes.map((note) => <li key={note}><p>{note}</p><button type="button" className="button button-quiet" aria-label={`Forget: ${note}`} onClick={() => actions.run({ type: "drop-taste", note }, { success: "Forgotten." })}>Forget it</button></li>)}</ul>
    </details>
  );
}
