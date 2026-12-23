"use client";

import Link from "next/link";
import { useState } from "react";
import type { GeminiMode } from "@/lib/ai/gemini";
import { advise, candidates, needsHelp, type Advice, type Direction, type Turn } from "@/lib/domain/companion";
import type { SceneName } from "@/lib/scenes";
import { getClient } from "@/lib/live/client";
import { useFamilr } from "./familr-provider";
import { WordsField } from "./fields";
import { Loading } from "./loading";
import { PageHead, Scene } from "./scene";

const IDEAS: Array<[string, SceneName]> = [
  ["A quiet morning on my own", "lake-lotus"], ["I’d like to play badminton with people", "sports-hall"],
  ["Food that tastes like home, not expensive", "thali"], ["I need help finding my way around", "old-street"],
];

const HINTS: Record<GeminiMode, string> = {
  off: "This matches your words to what’s on familr. It isn’t AI, and what you write stays on this page.",
  test: "What you write goes to Google’s Gemini, without your name. familr doesn’t keep it. While we’re testing, people at Google may read it, so use made-up details.",
  on: "What you write goes to Google’s Gemini, without your name. familr doesn’t keep it. Leave out anything private.",
};

export function Companion({ ai, mapOpen }: { ai: GeminiMode; mapOpen: boolean }) {
  const { state, meta } = useFamilr();
  const [text, setText] = useState("");
  const [turns, setTurns] = useState<Turn[]>([]);
  const [answer, setAnswer] = useState<(Advice & { ai: boolean }) | null>(null);
  const [busy, setBusy] = useState(false);
  if (!meta.ready) return <Loading />;
  const list = candidates(state);
  const mode = meta.live && state.member ? ai : "off";
  const talking = turns.length > 0;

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
        body: JSON.stringify({ turns: next, tastes: state.tastes, map: mapOpen, candidates: list.slice(0, 60).map(({ id, title, facts }) => ({ id, title, facts: facts.slice(0, 600) })) }),
      });
      if (!response.ok) throw new Error();
      setAnswer({ ...(await response.json()), ai: true });
    } catch {
      own();
    }
    setBusy(false);
  }
  /** A new wish starts afresh. Words typed under a question answer it. */
  const say = (words: string) => {
    if (!words.trim() || busy) return;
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
        <p className="hint">{HINTS[mode]} {mode === "off" ? null : <Link href="/privacy">How we use your data</Link>}</p>
      </form>
      <section aria-live="polite" aria-busy={busy}>
        {talking ? <ul className="said" aria-label="What you’ve said">{turns.filter(({ from }) => from === "member").map((turn, index) => <li key={index}>{turn.text}</li>)}</ul> : null}
        {answer && !busy ? (
          <>
            <h2>{answer.question ? "One small question" : answer.directions.length ? "You could try" : "Here’s a thought"}</h2>
            <p>{answer.reply}</p>
            {answer.question ? (
              <div className="stack">
                <p><strong>{answer.question.text}</strong></p>
                <div className="actions">{answer.question.choices.map((choice) => <button key={choice} type="button" className="button button-outline" onClick={() => say(choice)}>{choice}</button>)}</div>
              </div>
            ) : null}
            <ul className="cards">{answer.directions.map((each) => <Way key={each.id ?? each.search} way={each} href={list.find(({ id }) => id === each.id)?.href} facts={answer.ai ? list.find(({ id }) => id === each.id)?.facts : undefined} />)}</ul>
            {!answer.ai && mode !== "off" && !needsHelp(turns.map((turn) => turn.text).join(". ")) ? <p className="hint">The AI isn’t answering right now, so this matches your words to what’s on familr.</p> : null}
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
      <Tastes />
    </div>
  );
}

function Way({ way, href, facts }: { way: Direction; href?: string; facts?: string }) {
  const map = way.search ? `/nearby?${new URLSearchParams({ ...(way.area ? { area: way.area } : {}), q: way.search })}` : null;
  return (
    <li>
      <h3>{href ? <Link href={href}>{way.title}</Link> : way.title}</h3>
      <p className={way.weigh ? undefined : "muted"}>{way.why}</p>
      {way.weigh ? <p>Worth weighing up: {way.weigh}</p> : null}
      {facts ? <p className="muted">{facts}</p> : null}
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
