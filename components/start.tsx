"use client";

import { BriefcaseIcon } from "@phosphor-icons/react/dist/ssr/Briefcase";
import { CheckCircleIcon } from "@phosphor-icons/react/dist/ssr/CheckCircle";
import { CircleIcon } from "@phosphor-icons/react/dist/ssr/Circle";
import { GraduationCapIcon } from "@phosphor-icons/react/dist/ssr/GraduationCap";
import { UsersFourIcon } from "@phosphor-icons/react/dist/ssr/UsersFour";
import Link from "next/link";
import { useState } from "react";
import type { AiMode } from "@/lib/ai/openai";
import type { GuideAnswer } from "@/lib/ai/guide";
import { PERSONAS } from "@/lib/demo/personas";
import { needsHelp, HELP_FIRST } from "@/lib/domain/companion";
import { lookUp, nextStep, steps, TOPICS, type Help, type Step } from "@/lib/domain/guide";
import type { PersonaId } from "@/lib/domain/practice-types";
import { useFamilr } from "./familr-provider";
import { WordsField } from "./fields";
import { Loading } from "./loading";
import { PageHead } from "./scene";
import { useAi } from "./use-ai";

const ICONS: Record<PersonaId, typeof BriefcaseIcon> = { student: GraduationCapIcon, worker: BriefcaseIcon, parent: UsersFourIcon };
const PARTS: Step["part"][] = ["Find your way", "Join in", "Meet again", "Give something back"];

export function Start({ ai }: { ai: AiMode }) {
  const { state, actions, meta } = useFamilr();
  const model = useAi(ai);
  if (!meta.ready) return <Loading />;
  const persona = state.practice ? PERSONAS[state.practice] : null;
  const showing = Boolean(state.guide?.on);
  return (
    <div className="page narrow">
      <PageHead scene="first-day" title={persona ? `You’re practising as ${persona.name}` : "Let me show you around"}>
        <p className="lede">{persona ? "Everyone who writes to you is an AI member. Nothing here is real or reaches anyone." : "A few small steps, in the order most people need them. Skip any you like."}</p>
      </PageHead>
      <Path />
      {persona ? (
        <div className="actions">
          <button type="button" className="button button-outline" onClick={actions.leavePractice}>Leave practice</button>
        </div>
      ) : showing ? null : (
        <button type="button" className="button" onClick={() => actions.run({ type: "guide", on: true }, { success: "The next step now stays at the top of every page." })}>Guide me as I go</button>
      )}
      <Practice needsSignIn={model.needsSignIn} />
      <Ask model={model} />
    </div>
  );
}

function Path() {
  const { state } = useFamilr();
  const all = steps(state);
  const next = nextStep(state);
  return (
    <section className="guide-path">
      <h2>{all.every(({ done }) => done) ? "You’ve done all of it" : `${all.filter(({ done }) => done).length} of ${all.length} done`}</h2>
      {PARTS.map((part) => (
        <div key={part} className="guide-part">
          <h3>{part}</h3>
          <ul>
            {all.filter((step) => step.part === part).map((step) => (
              <li key={step.id} data-now={step.id === next?.id}>
                {step.done ? <CheckCircleIcon size={24} weight="fill" aria-hidden="true" /> : <CircleIcon size={24} aria-hidden="true" />}
                <div>
                  <p>{step.title}<span className="visually-hidden">{step.done ? ", done" : step.id === next?.id ? ", next" : ", not done yet"}</span></p>
                  {step.id === next?.id ? <><p className="muted">{step.why} {step.how}</p><Link className="button button-outline" href={step.href}>{step.link}</Link></> : null}
                </div>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}

function Practice({ needsSignIn }: { needsSignIn: boolean }) {
  const { state, actions, meta } = useFamilr();
  const replaces = !meta.live && Boolean(state.member) && !state.practice;
  return (
    <section>
      <h2>{state.practice ? "Practise as someone else" : "Or practise first, with AI members"}</h2>
      <p>Play a newcomer from their first invitation to hosting a plan. AI members write to you, invite you along and answer back. It takes about five minutes.{state.practice ? " Choosing someone starts again from day one." : replaces ? " This replaces what you’ve done in the prototype so far." : ""}</p>
      {needsSignIn && !state.practice ? (
        <div className="panel">
          <p>You’re signed out, so AI members will answer with ready-made replies. Sign in first and AI writes them.</p>
          <button type="button" className="button button-outline" onClick={actions.signIn}>Sign in for AI replies</button>
        </div>
      ) : null}
      <ul className="personas">
        {(Object.keys(PERSONAS) as PersonaId[]).map((id) => {
          const Icon = ICONS[id];
          const { name, title, about } = PERSONAS[id];
          return (
            <li key={id}>
              <button type="button" className="persona" aria-pressed={state.practice === id} onClick={() => actions.practise(id)}>
                <Icon size={32} weight="duotone" aria-hidden="true" />
                <span><strong>{name}. {title}</strong><span className="muted">{about}</span></span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

const HINTS: Record<AiMode, string> = {
  off: "This matches your words to a list of answers. It isn’t AI, and what you write stays on this page.",
  on: "Your question goes to OpenAI, without your name. familr doesn’t keep it. Leave out anything private.",
};
const SIGNED_OUT = "You’re signed out, so this matches your words to a list of answers. What you write stays on this page. Members can ask the AI.";
const FIRST_QUESTIONS = ["What if a plan is full?", "Can I go alone?", "Who can message me?"];

function Ask({ model }: { model: ReturnType<typeof useAi> }) {
  const { state, actions } = useFamilr();
  const [question, setQuestion] = useState("");
  const [asked, setAsked] = useState("");
  const [help, setHelp] = useState<(Help & { ai: boolean }) | null>(null);
  const [busy, setBusy] = useState(false);

  async function ask(words: string) {
    const text = words.trim();
    if (!text || busy) return;
    setAsked(text);
    setQuestion("");
    // Someone in danger gets a person’s number at once, and what they wrote goes nowhere
    if (needsHelp(text)) return setHelp({ answer: HELP_FIRST, topics: [], ai: false });
    if (model.mode === "off") return setHelp({ ...lookUp(text), ai: false });
    setBusy(true);
    const found = await model.ask<GuideAnswer>("/api/guide", { question: text });
    setHelp(found ? { answer: found.answer, topics: TOPICS.filter(({ id }) => found.topicIds.includes(id)), ai: true } : { ...lookUp(text), ai: false });
    setBusy(false);
  }

  return (
    <section id="ask">
      <h2>Ask how something works</h2>
      <form className="stack ask-form" onSubmit={(event) => { event.preventDefault(); void ask(question); }}>
        <WordsField label="Your question" value={question} max={300} rows={2} hint={model.needsSignIn ? SIGNED_OUT : HINTS[model.mode]} onValue={setQuestion} />
        <div className="actions">
          <button type="submit" className="button" aria-disabled={busy}>{busy ? "Looking…" : "Ask"}</button>
          {asked ? null : FIRST_QUESTIONS.map((each) => <button key={each} type="button" className="button button-outline" onClick={() => void ask(each)}>{each}</button>)}
          {model.needsSignIn && !state.practice ? <button type="button" className="button button-quiet" onClick={actions.signIn}>Sign in to ask the AI</button> : null}
        </div>
      </form>
      <div className="guide-answer" aria-live="polite" aria-busy={busy}>
        {help && !busy ? (
          <div className="panel panel-sage">
            <p className="muted">You asked: {asked}</p>
            <p>{help.answer}</p>
            {help.topics.length ? <div className="links">{help.topics.map((topic) => <Link key={topic.id} href={topic.href}>{topic.link}</Link>)}</div> : null}
            {model.mode !== "off" && !help.ai && help.topics.length ? <p className="hint">The AI isn’t answering right now, so this comes from a list of answers.</p> : null}
          </div>
        ) : null}
      </div>
    </section>
  );
}
