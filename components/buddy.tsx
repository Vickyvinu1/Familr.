"use client";

import { ChatsCircleIcon } from "@phosphor-icons/react/dist/ssr/ChatsCircle";
import { CheckCircleIcon } from "@phosphor-icons/react/dist/ssr/CheckCircle";
import { HandHeartIcon } from "@phosphor-icons/react/dist/ssr/HandHeart";
import { NotePencilIcon } from "@phosphor-icons/react/dist/ssr/NotePencil";
import Link from "next/link";
import { useState } from "react";
import { SLOTS } from "@/lib/domain/demand";
import { lookingFor } from "@/lib/domain/fit";
import { BUDDY_TOPICS, type BuddyRequest, type BuddyTopic } from "@/lib/domain/social-types";
import { LOCALITIES, type Locality, type Slot } from "@/lib/domain/types";
import { ConfirmButton } from "./confirm-button";
import { useFamilr } from "./familr-provider";
import { CheckField, CheckGroup, SelectField, WordsField } from "./fields";
import { Loading } from "./loading";
import { PageHead } from "./scene";
import { Steps } from "./steps";
import { Block, Report } from "./safety";

const list = new Intl.ListFormat("en-IN");

/** What needs an answer first, what’s finished last */
const ORDER: Array<BuddyRequest["status"]> = ["offered", "matched", "open", "resolved", "ended", "expired", "withdrawn"];

export function Buddy() {
  const { state, actions, meta } = useFamilr();
  if (!meta.ready) return <Loading />;
  const { buddy, requests, openRequests } = state.social;
  const asked = requests.filter(({ role }) => role === "asker").sort((a, b) => ORDER.indexOf(a.status) - ORDER.indexOf(b.status));
  const helping = requests.filter(({ role }) => role === "buddy");
  return (
    <div className="page narrow">
      <PageHead scene="buddy" title="A hand with one practical thing">
        <p className="lede">City Buddies are volunteers who know Bengaluru. It’s free, and it’s for things like finding a market, trying a bus route or turning up to a first activity.</p>
      </PageHead>

      <Steps steps={[[NotePencilIcon, "Ask", "Say what you need"], [HandHeartIcon, "Someone offers", "They don’t see your name yet"], [CheckCircleIcon, "You choose", "Or wait for someone else"], [ChatsCircleIcon, "Talk", "For this one thing"]]} />

      {asked.length ? (
        <section>
          <h2>What you’ve asked for</h2>
          <ul className="cards">{asked.map((request) => <Asked key={request.id} request={request} />)}</ul>
        </section>
      ) : null}

      <Ask />

      <section>
        <h2>How it works</h2>
        <ul className="stack">
          <li><strong>You both agree first.</strong> Volunteers see what you need, not your name. You see who’s offering and choose.</li>
          <li><strong>Then you can talk.</strong> You get a conversation for this one request. It closes when you’re done, or after 30 days.</li>
          <li><strong>Either of you can stop.</strong> Meet in public places. You can ask for someone else at any time, without a reason.</li>
          <li><strong>What it isn’t.</strong> Buddies don’t give legal, medical, financial or housing services, and never ask for money. In an emergency, call 112.</li>
        </ul>
      </section>

      {helping.length ? (
        <section>
          <h2>People you’re helping</h2>
          <ul className="cards">{helping.map((request) => <Helping key={request.id} request={request} />)}</ul>
        </section>
      ) : null}
      {buddy?.status === "approved" ? (
        <section>
          <h2>Requests you could take</h2>
          {buddy.paused ? <p>You’re taking a break, so we aren’t showing you any.</p> : openRequests.length ? (
            <ul className="cards">
              {openRequests.map((request) => (
                <li key={request.id}>
                  <h3>{BUDDY_TOPICS[request.topic]}</h3>
                  <p className="muted">{LOCALITIES[request.locality]}, {SLOTS[request.slot]}</p>
                  <p>{request.details}</p>
                  <button type="button" className="button button-outline" onClick={() => actions.run({ type: "buddy-offer", id: request.id }, { success: "Offered. We’ll show you their name if they say yes." })}>Offer to help</button>
                </li>
              ))}
            </ul>
          ) : <p>Nobody needs what you offer right now.</p>}
          <button type="button" className="button button-quiet" onClick={() => actions.run({ type: "buddy-pause", paused: !buddy.paused }, { success: buddy.paused ? "Welcome back." : "You won’t get requests until you come back." })}>{buddy.paused ? "Start taking requests again" : "Take a break"}</button>
        </section>
      ) : null}
      <Volunteer />
    </div>
  );
}

const WHERE: Record<BuddyRequest["status"], string> = {
  open: "Looking for someone who can help. This can take a few days.",
  offered: "Someone has offered to help.",
  matched: "You’re matched.",
  resolved: "Sorted.",
  ended: "Ended.",
  expired: "Nobody was free in two weeks. You can ask again.",
  withdrawn: "You took this back.",
};

function Asked({ request }: { request: BuddyRequest }) {
  const { actions } = useFamilr();
  const { id, person, status } = request;
  const close = (outcome: "resolved" | "rematch" | "withdrawn", success: string) => () => actions.run({ type: "buddy-close", id, outcome }, { success });
  return (
    <li>
      <h3>{BUDDY_TOPICS[request.topic]}</h3>
      <p className="muted">{LOCALITIES[request.locality]}, {SLOTS[request.slot]}</p>
      <p>{request.details}</p>
      <p className={status === "offered" ? "status status-offer" : "status"}>{person && status === "offered" ? `${person.name} has offered to help.` : person && status === "matched" ? `${person.name} is your buddy for this.` : WHERE[status]}</p>
      {person && status === "offered" ? (
        <>
          <p>{person.about}</p>
          <div className="actions">
            <button type="button" className="button" onClick={() => actions.run({ type: "buddy-answer", id, accept: true }, { success: `You’re matched with ${person.name}.` })}>Yes, please</button>
            <button type="button" className="button button-quiet" onClick={() => actions.run({ type: "buddy-answer", id, accept: false }, { success: "We’ll keep looking. We don’t say why." })}>Someone else</button>
          </div>
        </>
      ) : null}
      {person && status === "matched" ? (
        <>
          <div className="actions">
            <Link className="button" href={`/talk/buddy-${id}`}>Talk to {person.name}</Link>
            <button type="button" className="button button-outline" onClick={close("resolved", "Glad that’s sorted.")}>It’s sorted</button>
            <button type="button" className="button button-quiet" onClick={close("rematch", "We’ll look for someone else.")}>Find someone else</button>
          </div>
          <details className="more"><summary>Something wrong?</summary><div className="more-body"><Report kind="person" id={person.id} label={`Report ${person.name}`} /><Block id={person.id} name={person.name} /></div></details>
        </>
      ) : null}
      {status === "open" || status === "offered" ? (
        <ConfirmButton question="Take this request back?" confirmLabel="Take it back" keepLabel="Keep it open" onConfirm={close("withdrawn", "Your request is closed.")}>I don’t need this any more</ConfirmButton>
      ) : null}
    </li>
  );
}

function Helping({ request }: { request: BuddyRequest }) {
  const { actions } = useFamilr();
  const { id, person, status } = request;
  return (
    <li>
      <h3>{BUDDY_TOPICS[request.topic]}{person ? ` for ${person.name}` : ""}</h3>
      <p>{request.details}</p>
      <p className="status">{status === "offered" ? "You’ve offered. They decide whether to say yes." : status === "matched" ? "You’re helping with this." : status === "resolved" ? "Sorted. Thank you." : "Closed."}</p>
      {status === "matched" && person ? <Link className="button" href={`/talk/buddy-${id}`}>Talk to {person.name}</Link> : null}
      {status === "matched" || status === "offered" ? (
        <ConfirmButton question="Stop helping with this? Their request goes to someone else." confirmLabel="Stop helping" keepLabel="Carry on" onConfirm={() => actions.run({ type: "buddy-close", id, outcome: "ended" }, { success: "That’s fine. Someone else can take it now." })}>I can’t do this one</ConfirmButton>
      ) : null}
      {person && status === "matched" ? <details className="more"><summary>Something wrong?</summary><div className="more-body"><Report kind="person" id={person.id} label={`Report ${person.name}`} /><Block id={person.id} name={person.name} /></div></details> : null}
    </li>
  );
}

function Ask() {
  const { state, actions } = useFamilr();
  const [topic, setTopic] = useState<BuddyTopic>("everyday");
  const [locality, setLocality] = useState<Locality>(lookingFor(state).locality ?? "hsr");
  const [slot, setSlot] = useState<Slot>("saturday-morning");
  const [details, setDetails] = useState("");
  return (
    <form
      className="panel panel-sage"
      onSubmit={(event) => {
        event.preventDefault();
        actions.run({ type: "buddy-ask", topic, locality, slot, details }, { success: "Asked. Volunteers can see it, without your name.", onDone: () => setDetails("") });
      }}
    >
      <h2>What would help?</h2>
      <SelectField label="It’s about" value={topic} options={BUDDY_TOPICS} onChange={(value) => value && setTopic(value)} />
      <div className="field-row">
        <SelectField label="Around" value={locality} options={LOCALITIES} onChange={(value) => value && setLocality(value)} />
        <SelectField label="You’re usually free" value={slot} options={SLOTS} onChange={(value) => value && setSlot(value)} />
      </div>
      <WordsField label="In a sentence or two" value={details} max={500} rows={3} onValue={setDetails} hint="Leave out your name, address and phone number." />
      <button className="button" type="submit">Ask for a buddy</button>
    </form>
  );
}

function Volunteer() {
  const { state, actions } = useFamilr();
  const current = state.social.buddy;
  const [topics, setTopics] = useState<BuddyTopic[]>(current?.topics ?? []);
  const [localities, setLocalities] = useState<Locality[]>(current?.localities ?? []);
  const [slots, setSlots] = useState<Slot[]>(current?.slots ?? []);
  const [about, setAbout] = useState(current?.about ?? "");
  const [agree, setAgree] = useState(false);
  if (current?.status === "declined") return <section><h2>Volunteering</h2><p>We couldn’t take you on as a buddy this time. There are other ways to help in <Link href="/community">Community</Link>.</p></section>;
  return (
    <section>
      <h2>{current ? "What you offer" : "Know the city already?"}</h2>
      <p>{current?.status === "pending" ? "Thanks for applying. The team checks every buddy before they see any requests." : current ? `${list.format(current.topics.map((topic) => BUDDY_TOPICS[topic]))}. Around ${list.format(current.localities.map((each) => LOCALITIES[each]))}.` : "An hour of your time can change someone’s first month here. We check everyone before they start."}</p>
      <details className="more">
        <summary>{current ? "Change what you offer" : "Become a City Buddy"}</summary>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            actions.run({ type: "buddy-apply", topics, localities, slots, about, agree }, { success: current ? "Saved." : "Thanks. We’ll check your application." });
          }}
        >
          <CheckGroup label="What you could help with" options={BUDDY_TOPICS} value={topics} onChange={setTopics} />
          <CheckGroup label="Where" options={LOCALITIES} value={localities} onChange={setLocalities} />
          <CheckGroup label="When" options={SLOTS} value={slots} onChange={setSlots} />
          <WordsField label="About you" value={about} max={300} rows={3} onValue={setAbout} hint="People see this with your first name when you offer to help." />
          <CheckField checked={agree} onChange={setAgree}>I’ll volunteer for free, meet in public places and never offer paid services here</CheckField>
          <button className="button" type="submit">{current ? "Save" : "Apply"}</button>
        </form>
      </details>
    </section>
  );
}
