"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { readMessage } from "@/lib/domain/share";
import { openThreads } from "@/lib/domain/social";
import { dropDraft, readDraft } from "@/lib/drafts";
import { useFamilr } from "./familr-provider";
import { WordsField } from "./fields";
import { Loading } from "./loading";
import { Report } from "./safety";
import { formatWhen } from "./when";

const LOOK_AGAIN_MS = 10_000;

export function Talk({ threadKey }: { threadKey: string }) {
  const { state, actions, meta } = useFamilr();
  const [body, setBody] = useState(() => readDraft(threadKey));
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
                <p className="muted">{message.authorId === "you" ? "You" : message.author}, {formatWhen(message.at)}</p>
                <Body text={message.body} />
                {message.authorId === "you" ? null : <Report kind="message" id={message.id} />}
              </li>
            ))}
          </ul>
        ) : <p>No messages yet. A time and a place is a good first one.</p>}
        <div ref={end} />
      </section>
      <form
        className="stack"
        onSubmit={(event) => {
          event.preventDefault();
          actions.run({ type: "say", key: threadKey, body }, { onDone: () => { setBody(""); dropDraft(threadKey); } });
        }}
      >
        <WordsField label="Your message" value={body} max={1000} rows={3} onValue={setBody} />
        <div className="actions">
          <button className="button" type="submit">Send</button>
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
