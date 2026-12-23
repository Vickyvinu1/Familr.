"use client";

import { ChatTeardropTextIcon } from "@phosphor-icons/react/dist/ssr/ChatTeardropText";
import { FlowerIcon } from "@phosphor-icons/react/dist/ssr/Flower";
import { LightbulbIcon } from "@phosphor-icons/react/dist/ssr/Lightbulb";
import Link from "next/link";
import { useState } from "react";
import { canPropose } from "@/lib/domain/social";
import { INTERESTS, LOCALITIES, type Interest, type Locality } from "@/lib/domain/types";
import { communityScene } from "@/lib/scenes";
import { useFamilr } from "./familr-provider";
import { CheckField, SelectField, TextField, WordsField } from "./fields";
import { Loading } from "./loading";
import { PageHead, Scene } from "./scene";
import { Steps } from "./steps";

const PROPOSAL = { pending: "We’re looking at it", approved: "Open now", declined: "Not this time" };

export function Communities() {
  const { state, meta } = useFamilr();
  if (!meta.ready) return <Loading />;
  const { communities, proposals } = state.social;
  const mine = communities.filter(({ joined }) => joined);
  const others = communities.filter(({ joined }) => !joined);
  const list = (items: typeof communities) => (
    <ul className="cards">
      {items.map((community) => (
        <li key={community.id} className="community-row">
          <Scene name={communityScene(community)} sizes="9rem" />
          <div>
          <h3><Link href={`/community/${community.id}`}>{community.name}</Link></h3>
          <p>{community.about}</p>
          <p className="muted">
            {community.members === null ? "Fewer than 3 members" : `${community.members} members`}
            {community.thanks ? `, ${community.thanks} helpful answers this month` : ""}
          </p>
          </div>
        </li>
      ))}
    </ul>
  );
  return (
    <div className="page narrow">
      <PageHead scene="community" title="Ask, share, or help someone out">
        <p className="lede">Each community is about one interest. You can read without joining.</p>
      </PageHead>
      <Steps steps={[[ChatTeardropTextIcon, "Ask", "With your name or without it"], [LightbulbIcon, "Answer", "What worked for you is enough"], [FlowerIcon, "Say it helped", "They’ll know, and it counts"]]} />
      {mine.length ? <section><h2>Yours</h2>{list(mine)}</section> : null}
      {others.length ? <section><h2>{mine.length ? "Others" : "Open to everyone"}</h2>{list(others)}</section> : null}
      <section className="panel panel-sage">
        <h2>Want one person’s help?</h2>
        <p>A City Buddy is a volunteer who knows the city and gives you a hand with one practical thing.</p>
        <Link className="button" href="/buddy">Find a City Buddy</Link>
      </section>
      {proposals.length ? (
        <section>
          <h2>Communities you suggested</h2>
          <ul className="simple-list">{proposals.map((proposal) => <li key={proposal.id}>{proposal.name} <span className="muted">{PROPOSAL[proposal.status]}</span></li>)}</ul>
        </section>
      ) : null}
      {state.member ? <Suggest /> : null}
    </div>
  );
}

function Suggest() {
  const { state, actions } = useFamilr();
  const [name, setName] = useState("");
  const [about, setAbout] = useState("");
  const [interest, setInterest] = useState<Interest>("badminton");
  const [locality, setLocality] = useState<Locality | "">("");
  const [agree, setAgree] = useState(false);
  const ready = canPropose(state, interest, locality || null);
  return (
    <section>
      <details className="more">
        <summary>Suggest a new community</summary>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            actions.run({ type: "propose-community", name, about, interest, locality: locality || null, agree }, {
              success: "Thanks. We check every new community before it opens.",
              onDone: () => { setName(""); setAbout(""); setAgree(false); },
            });
          }}
        >
          <p>{ready ? "Tell us what it’s for, and we’ll take a look." : "This opens up once you’ve contributed three times, or when five people have asked for the same thing."}</p>
          <div className="field-row">
            <SelectField label="Interest" value={interest} options={INTERESTS} onChange={(value) => value && setInterest(value)} />
            <SelectField label="Area" value={locality} options={LOCALITIES} empty="All of Bengaluru" onChange={setLocality} />
          </div>
          <TextField label="Name" path="community-name" value={name} maxLength={60} onValue={setName} />
          <WordsField label="What it’s for" value={about} max={200} rows={2} onValue={setAbout} />
          <CheckField checked={agree} onChange={setAgree}>I’ll welcome people, keep it on topic and report problems</CheckField>
          <button className="button button-outline" type="submit">Send suggestion</button>
        </form>
      </details>
    </section>
  );
}
