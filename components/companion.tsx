"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { advise, candidates, type Advice } from "@/lib/domain/companion";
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

export function Companion({ aiEnabled }: { aiEnabled: boolean }) {
  const { state, meta } = useFamilr();
  const [text, setText] = useState("");
  const [answer, setAnswer] = useState<(Advice & { ai: boolean }) | null>(null);
  const [busy, setBusy] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  // The answer opens below the form, often out of sight, so go to it
  useEffect(() => {
    if (!answer) return;
    heading.current?.focus({ preventScroll: true });
    heading.current?.scrollIntoView({ block: "start" });
  }, [answer]);
  if (!meta.ready) return <Loading />;
  const list = candidates(state);
  const useAi = aiEnabled && meta.live && Boolean(state.member);

  async function ask(question: string) {
    if (!question.trim() || busy) return;
    setText(question);
    if (!useAi) return setAnswer({ ...advise(state, question), ai: false });
    setBusy(true);
    try {
      const token = (await (await getClient()).auth.getSession()).data.session?.access_token;
      const response = await fetch("/api/companion", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ text: question, candidates: list.slice(0, 60).map(({ id, title, facts }) => ({ id, title, facts: facts.slice(0, 600) })) }),
      });
      if (!response.ok) throw new Error();
      setAnswer({ ...(await response.json()), ai: true });
    } catch {
      setAnswer({ ...advise(state, question), ai: false });
    }
    setBusy(false);
  }

  const found = answer ? answer.ids.flatMap((id) => list.find((each) => each.id === id) ?? []) : [];
  return (
    <div className="page narrow">
      <PageHead scene="ask" title="What do you feel like doing?">
        <p className="lede">Say it in your own words. You’ll get a few things that are really here, and you decide.</p>
      </PageHead>
      <form className="stack" onSubmit={(event) => { event.preventDefault(); void ask(text); }}>
        <WordsField label="What you’re after" value={text} max={500} rows={3} onValue={setText} />
        <div className="actions"><button className="button" type="submit" aria-disabled={busy}>{busy ? "Thinking it through…" : "Suggest something"}</button></div>
        <p className="hint">{useAi ? "What you write goes to an AI service, without your name. familr doesn’t keep it. Leave out anything private." : "This matches your words to what’s on familr. It isn’t AI, and what you write stays on this page."}</p>
      </form>
      <section aria-live="polite">
        {answer ? (
          <>
            <h2 ref={heading} tabIndex={-1}>{found.length ? "You could try" : "Here’s a thought"}</h2>
            <p>{answer.reply}</p>
            <ul className="cards">{found.map(({ id, href, title, facts }) => <li key={id}><h3><Link href={href}>{title}</Link></h3><p className="muted">{facts}</p></li>)}</ul>
            {answer.ai ? <p className="hint">Suggested by AI from what’s on familr. Check the details on each page.</p> : null}
          </>
        ) : (
          <>
            <h2>Not sure how to start?</h2>
            <ul className="tiles">{IDEAS.map(([idea, scene]) => <li key={idea}><button type="button" className="tile" onClick={() => void ask(idea)}><Scene name={scene} sizes="(min-width: 768px) 16rem, 50vw" /><span>{idea}</span></button></li>)}</ul>
          </>
        )}
      </section>
    </div>
  );
}
