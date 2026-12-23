"use client";

import Link from "next/link";
import { useState } from "react";
import type { Wish } from "@/lib/domain/nearby";
import { invitation, mention, peopleToAsk, question } from "@/lib/domain/share";
import { addDays } from "@/lib/domain/time";
import type { Locality } from "@/lib/domain/types";
import { useFamilr } from "./familr-provider";
import { SelectField, TextField, WordsField } from "./fields";

const MOST_WORDS = 300;

function useSend() {
  const { state, actions } = useFamilr();
  const people = peopleToAsk(state);
  const [chosen, setChosen] = useState("");
  const [words, setWords] = useState("");
  const [sent, setSent] = useState("");
  const key = Object.hasOwn(people, chosen) ? chosen : Object.keys(people)[0] ?? "";
  const send = (body: string) => actions.run({ type: "say", key, body }, { success: `Sent to ${people[key]}.`, onDone: () => { setWords(""); setSent(key); } });
  return { people, who: <SelectField label="Who" value={key} options={people} onChange={setChosen} />, words, setWords, send, after: sent ? <Link className="text-link" href={`/talk/${sent}`}>See the conversation</Link> : null };
}

/** Sends a message to a circle or connection. Nobody outside familr can be invited. */
export function Invite({ id, name }: { id: string; name: string }) {
  const { state } = useFamilr();
  const { people, who, words, setWords, send, after } = useSend();
  const [day, setDay] = useState("");
  return (
    <details className="more-choices">
      <summary aria-label={`Invite or tell someone: ${name}`}>Invite or tell someone</summary>
      {Object.keys(people).length ? (
        <form className="stack" onSubmit={(event) => { event.preventDefault(); send(invitation(name, id, day, words)); }}>
          {who}
          <TextField label="Day, if you have one in mind" type="date" path={`invite-day-${id}`} value={day} min={state.today} max={addDays(state.today, 28)} onValue={setDay} />
          <WordsField label="Anything to add" value={words} max={MOST_WORDS} rows={2} onValue={setWords} />
          <div className="actions">
            <button className="button button-outline" type="submit">Invite</button>
            <button className="button button-quiet" type="button" onClick={() => send(mention(name, id, words))}>Just tell them about it</button>
          </div>
          {after}
        </form>
      ) : <p>You can invite people once you’re connected or share a circle. <Link href="/circles">See how that starts</Link></p>}
    </details>
  );
}

export function AskSomeone({ wish, area }: { wish: Wish; area: Locality | null }) {
  const { people, who, words, setWords, send, after } = useSend();
  if (!Object.keys(people).length) return null;
  return (
    <details className="more-choices">
      <summary>Ask someone what they’d recommend</summary>
      <form className="stack" onSubmit={(event) => { event.preventDefault(); send(question(wish, area, words)); }}>
        {who}
        <WordsField label="Anything to add" value={words} max={MOST_WORDS} rows={2} onValue={setWords} hint={`They’ll see what you’re looking for${area ? " and the area" : ", but not where you are"}.`} />
        <button className="button button-outline" type="submit">Ask</button>
        {after}
      </form>
    </details>
  );
}
