"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { AiMode } from "@/lib/ai/openai";
import type { MemberReply } from "@/lib/ai/member";
import { HELP_FIRST, needsHelp } from "@/lib/domain/companion";
import { planFor, readyReply, responder } from "@/lib/domain/practice";
import { readMessage } from "@/lib/domain/share";
import { openThreads } from "@/lib/domain/social";
import type { Message } from "@/lib/domain/social-types";
import { dropDraft, readDraft } from "@/lib/drafts";
import { AiTag } from "./ai-tag";
import { useFamilr } from "./familr-provider";
import { WordsField } from "./fields";
import { Loading } from "./loading";
import { Report } from "./safety";
import { useAi } from "./use-ai";
import { formatWhen } from "./when";

const LOOK_AGAIN_MS = 10_000;
/** Long enough to notice that someone is answering */
const PAUSE_MS = 700;
const LINES_SENT = 10;

const HINTS: Record<AiMode, string> = {
  off: "Replies here are ready-made. Nothing you write leaves your browser.",
  on: "AI from OpenAI writes the replies, so this conversation goes there. familr doesn’t keep it. Leave out anything private.",
};

/** The conversation as turns, joining what one side said in a row */
function linesOf(messages: Message[]) {
  const lines: Array<{ from: "newcomer" | "member"; text: string }> = [];
  for (const { authorId, body: written } of messages) {
    const body = readMessage(written).text;
    const from = authorId === "you" ? "newcomer" as const : "member" as const;
    const last = lines.at(-1);
    if (last?.from === from) last.text = `${last.text}\n${body}`.slice(-1000);
    else lines.push({ from, text: body });
  }
  return lines.slice(-LINES_SENT);
}

export function Talk({ threadKey, ai }: { threadKey: string; ai: AiMode }) {
  const { state, actions, meta } = useFamilr();
  const [body, setBody] = useState(() => readDraft(threadKey));
  const [answering, setAnswering] = useState("");
  const [helpFirst, setHelpFirst] = useState(false);
  const model = useAi(ai);
  const latest = useRef(model);
  latest.current = model;
  const end = useRef<HTMLDivElement>(null);
  const thread = openThreads(state).find(({ key }) => key === threadKey);
  const messages = state.social.messages[threadKey] ?? [];
  const blocked = new Set(state.social.blocked.map((person) => person.id));
  const unread = state.social.unread[threadKey];
  const open = Boolean(thread);

  useEffect(() => {
    if (open && unread) actions.run({ type: "read", key: threadKey });
  }, [actions, open, threadKey, unread]);
  useEffect(() => {
    if (!meta.live || !open) return;
    const timer = setInterval(() => document.visibilityState === "visible" && actions.refresh(), LOOK_AGAIN_MS);
    return () => clearInterval(timer);
  }, [actions, meta.live, open]);
  useEffect(() => {
    if (messages.length > 3) end.current?.scrollIntoView({ block: "nearest" });
  }, [messages.length]);

  // In practice an AI member answers whatever was said last, here or from the map. Real conversations wait for real people.
  const asked = useRef("");
  const last = messages.at(-1);
  const unanswered = state.practice && open && last?.authorId === "you" ? last.id : "";
  useEffect(() => {
    if (!unanswered || asked.current === unanswered) return;
    asked.current = unanswered;
    void answer.current();
  }, [unanswered]);
  const answer = useRef(async () => {});
  answer.current = async () => {
    const person = responder(state, threadKey);
    const text = last?.body ?? "";
    if (!person) return;
    if (needsHelp(text)) return setHelpFirst(true);
    setHelpFirst(false);
    setAnswering(person.name);
    await new Promise((resolve) => setTimeout(resolve, PAUSE_MS));
    const found = await latest.current.ask<MemberReply>("/api/member", { personId: person.id, planId: planFor(state, threadKey, person.id)?.id ?? null, lines: linesOf(messages) });
    setAnswering("");
    if (found && "help" in found) return setHelpFirst(true);
    actions.run({ type: "member-says", key: threadKey, personId: person.id, body: found?.reply ?? readyReply(state, threadKey, person, text) });
  };

  if (!meta.ready) return <Loading />;
  if (!thread) {
    return (
      <div className="page narrow">
        <h1>This conversation isn’t open</h1>
        <p>Plan conversations close a week after the plan. Others close when someone leaves.</p>
        <Link className="button" href="/circles">See your conversations</Link>
      </div>
    );
  }
  return (
    <div className="page narrow">
      <h1>{thread.title}</h1>
      <p className="lede">{thread.about}. {threadKey.startsWith("direct-") ? "Only the two of you can read this." : threadKey.startsWith("buddy-") ? "Only the two of you can read this. It closes when the request does." : "Everyone in it can read this."}</p>
      <section>
        <h2 className="visually-hidden">Messages</h2>
        {messages.length ? (
          <ul className="talk" aria-live="polite">
            {messages.filter((message) => !blocked.has(message.authorId)).map((message) => (
              <li key={message.id} data-mine={message.authorId === "you"}>
                <p className="muted">{message.authorId === "you" ? "You" : message.author}, {formatWhen(message.at)} {state.practice && message.authorId !== "you" ? <AiTag /> : null}</p>
                <Body text={message.body} />
                {message.authorId === "you" ? null : <Report kind="message" id={message.id} />}
              </li>
            ))}
          </ul>
        ) : <p>No messages yet. A time and a place is a good first one.</p>}
        <p className="muted answering" role="status">{answering ? `${answering} is answering…` : ""}</p>
        {helpFirst ? <p className="panel" role="alert">{HELP_FIRST}</p> : null}
        <div ref={end} />
      </section>
      <form
        className="stack"
        onSubmit={(event) => {
          event.preventDefault();
          if (answering) return;
          actions.run({ type: "say", key: threadKey, body }, { onDone: () => { setBody(""); dropDraft(threadKey); } });
        }}
      >
        <WordsField label="Your message" value={body} max={1000} rows={3} hint={state.practice ? `${HINTS[model.mode]}${model.needsSignIn ? " To have AI answer, leave practice and sign in first." : ""}` : undefined} onValue={setBody} />
        <div className="actions">
          <button className="button" type="submit" aria-disabled={Boolean(answering)}>Send</button>
          {meta.live ? <button className="button button-quiet" type="button" onClick={actions.refresh}>Check for new messages</button> : null}
        </div>
      </form>
    </div>
  );
}

function Body({ text }: { text: string }) {
  const message = readMessage(text);
  return <><p className="body">{message.text}</p>{message.href ? <Link className="text-link" href={message.href}>See it on the map</Link> : null}</>;
}
