"use client";

import Link from "next/link";
import { useState } from "react";
import { findPlace, type MyPlace, type PlaceKind } from "@/lib/domain/places";
import { joinedCircles } from "@/lib/domain/tips";
import { addDays, formatShortDate } from "@/lib/domain/time";
import { useFamilr } from "./familr-provider";
import { SelectField, TextField, WordsField } from "./fields";
import { Invite } from "./share";

const times = (count: number) => (count === 1 ? "once" : count === 2 ? "twice" : `${count} times`);

/** Where a place stands for the member, in one line */
export function placeStatus(place: MyPlace, today: string): string {
  const been = place.visits.length ? `You’ve been ${times(place.visits.length)}` : "";
  if (place.stage === "todo") {
    const day = !place.on ? "On your to-do list" : place.on < today ? `You meant to go on ${formatShortDate(place.on)}` : `On your to-do list for ${formatShortDate(place.on)}`;
    return been ? `${day}. ${been} before.` : `${day}.`;
  }
  if (place.stage === "been") return `${been}, last on ${formatShortDate(place.visits.at(-1)!)}.`;
  return been ? `Saved. ${been}.` : "Saved.";
}

type Props = { id: string; kind: PlaceKind; name: string };

/** Everything a member can do with a place on the map. `name` tells buttons in a list apart. */
export function PlaceActions(props: Props) {
  const { state } = useFamilr();
  return <><Keep {...props} />{state.member ? <><Recommend id={props.id} name={props.name} /><Invite id={props.id} name={props.name} /></> : null}</>;
}

function Keep({ id, kind, name }: Props) {
  const { state, actions } = useFamilr();
  const place = findPlace(state, id);
  const keep = (stage: "saved" | "todo", on: string | null, success: string) => actions.run({ type: "keep-place", id, kind: place?.kind ?? kind, stage, on }, { success });
  const wentToday = place?.visits.includes(state.today);

  if (!place) {
    return (
      <div className="actions">
        <button type="button" className="button" onClick={() => keep("saved", null, "Saved to your places.")}>Save</button>
        <button type="button" className="button button-outline" onClick={() => keep("todo", null, "It’s on your to-do list.")}>Want to go</button>
      </div>
    );
  }
  return (
    <div className="place-actions">
      <p className="going">{placeStatus(place, state.today)}</p>
      <div className="actions">
        {place.stage === "todo" ? null : <button type="button" className="button button-outline" aria-label={`${place.stage === "been" ? "Want to go again" : "Want to go"}: ${name}`} onClick={() => keep("todo", null, "It’s on your to-do list.")}>{place.stage === "been" ? "Want to go again" : "Want to go"}</button>}
        {wentToday ? null : <button type="button" className="button button-outline" aria-label={`I went today: ${name}`} onClick={() => actions.run({ type: "went-place", id }, { success: "Noted. Going back is how a place becomes yours." })}>I went today</button>}
        {place.stage === "todo" ? <button type="button" className="button button-quiet" aria-label={`Just keep it saved: ${name}`} onClick={() => keep("saved", null, "Off your to-do list, and still saved.")}>Just keep it saved</button> : null}
        <button type="button" className="button button-quiet" aria-label={`Remove: ${name}`} onClick={() => actions.run({ type: "drop-place", id }, { success: "Removed from your places." })}>Remove</button>
      </div>
      {place.stage === "todo" ? <PickDay key={place.on} id={id} on={place.on} name={name} onPick={(day) => keep("todo", day, day ? `It’s on your list for ${formatShortDate(day)}.` : "No day set. It’s still on your list.")} /> : null}
      <Note key={place.note} id={id} note={place.note} name={name} />
    </div>
  );
}

/** A step of its own, so nothing someone saves for themselves reaches anyone */
function Recommend({ id, name }: Omit<Props, "kind">) {
  const { state, actions } = useFamilr();
  const circles = joinedCircles(state);
  const own = state.tips.filter((tip) => tip.id === id && !tip.by && circles.some((circle) => circle.id === tip.circleId));
  const nameOf = (circleId: string) => circles.find((circle) => circle.id === circleId)!.name;
  const [chosen, setChosen] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const circleId = circles.some((circle) => circle.id === chosen) ? chosen! : circles[0]?.id ?? "";
  return (
    <>
      {own.map((tip) => (
        <div key={tip.circleId} className="near-own">
          <p>You recommended this to {nameOf(tip.circleId)}.</p>
          <button type="button" className="button button-quiet" aria-label={`Take back from ${nameOf(tip.circleId)}: ${name}`} onClick={() => actions.run({ type: "unrecommend-place", id, circleId: tip.circleId }, { success: "Taken back. Your circle no longer sees it." })}>Take back</button>
        </div>
      ))}
      <details className="more-choices">
        <summary aria-label={`Recommend to a circle: ${name}`}>Recommend to a circle</summary>
        {circles.length ? (
          <form onSubmit={(event) => {
            event.preventDefault();
            actions.run({ type: "recommend-place", id, circleId, note }, { success: `Recommended to ${nameOf(circleId)}.` });
          }}>
            <SelectField label="Circle" value={circleId} options={Object.fromEntries(circles.map((circle) => [circle.id, circle.name]))} onChange={(value) => setChosen(value)} />
            <WordsField label="Why you like it, if you want to say" value={note} max={200} rows={2} onValue={setNote} hint="Everyone in the circle sees your name and this note." />
            <button className="button button-outline" type="submit">Recommend</button>
          </form>
        ) : <p>You’re not in a circle yet. <Link href="/circles">See how circles start</Link></p>}
      </details>
    </>
  );
}

function PickDay({ id, on, name, onPick }: { id: string; on: string | null; name: string; onPick: (day: string | null) => void }) {
  const { state } = useFamilr();
  const [day, setDay] = useState(on && on >= state.today ? on : addDays(state.today, 1));
  return (
    <details className="more-choices">
      <summary aria-label={`${on ? "Change the day" : "Pick a day"}: ${name}`}>{on ? "Change the day" : "Pick a day"}</summary>
      <form onSubmit={(event) => { event.preventDefault(); if (day) onPick(day); }}>
        <TextField label="Day" type="date" path={`place-day-${id}`} value={day} min={state.today} max={addDays(state.today, 28)} required onValue={setDay} hint="Check the opening hours for that day first." />
        <div className="actions">
          <button className="button button-outline" type="submit">Set the day</button>
          {on ? <button className="button button-quiet" type="button" onClick={() => onPick(null)}>Leave the day open</button> : null}
        </div>
      </form>
    </details>
  );
}

function Note({ id, note, name }: { id: string; note: string; name: string }) {
  const { actions } = useFamilr();
  const [text, setText] = useState(note);
  return (
    <details className="more-choices">
      <summary aria-label={`${note ? "Change your note" : "Add a note"}: ${name}`}>{note ? "Change your note" : "Add a note"}</summary>
      <form onSubmit={(event) => { event.preventDefault(); actions.run({ type: "note-place", id, note: text }, { success: text.trim() ? "Note kept. Only you can see it." : "Note removed." }); }}>
        <WordsField label="Your note" value={text} max={200} rows={2} onValue={setText} hint="Only you can see it." />
        <button className="button button-outline" type="submit">Keep note</button>
      </form>
    </details>
  );
}
