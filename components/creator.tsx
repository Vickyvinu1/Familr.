"use client";

import Link from "next/link";
import { useState } from "react";
import { amountOf, formatRupees } from "@/lib/domain/fit";
import { isPast } from "@/lib/domain/selectors";
import { useFamilr } from "./familr-provider";
import { CheckField, TextField, WordsField } from "./fields";
import { Loading } from "./loading";
import { PageHead } from "./scene";

export function Creator() {
  const { state, actions, meta } = useFamilr();
  const [skill, setSkill] = useState("");
  const [about, setAbout] = useState("");
  const [agree, setAgree] = useState(false);
  if (!meta.ready) return <Loading />;
  const { creator, paidOpen } = state.social;
  const paid = state.published.filter((plan) => plan.format === "paid");
  const earned = paid.filter((plan) => isPast(state, plan)).reduce((total, plan) => total + plan.stages.reduce((sum, stage) => sum + amountOf(stage.cost) * Math.max(0, stage.taken - (plan.freePlaces ?? 0)), 0), 0);
  return (
    <div className="page narrow">
      <PageHead scene="block-printing" title={creator?.status === "approved" ? "Your paid experiences" : "Teach or host something you’re good at"}>
        <p className="lede">Creators are individual people, never companies. You set a clear price, and everyone sees it before they join.</p>
      </PageHead>
      {creator?.status === "approved" ? (
        <>
          <section className="panel panel-sage">
            <h2>You’re a verified creator</h2>
            {paidOpen ? <Link className="button" href="/create">Plan an experience</Link> : <p>Paid experiences aren’t open yet. We still have to settle how payments and refunds work, and we’ll tell you when they do.</p>}
          </section>
          {paid.length ? (
            <section>
              <h2>{meta.live ? "Published" : "Earnings, simulated"}</h2>
              {meta.live ? null : <p>{formatRupees(earned)} from experiences that have taken place. No real money is involved.</p>}
              <ul className="simple-list">{paid.map((plan) => <li key={plan.id}><Link href={`/plans/${plan.id}`}>{plan.title}</Link></li>)}</ul>
            </section>
          ) : null}
          <section>
            <h2>Give a place away</h2>
            <p>Each experience can include free places. When someone uses one it counts as a contribution. Charging for the rest doesn’t earn credits.</p>
          </section>
        </>
      ) : creator ? (
        <section className="panel">
          <h2>{creator.status === "pending" ? "We’re looking at your application" : "Not this time"}</h2>
          <p>{creator.status === "pending" ? "Someone from the team checks who you are and what you offer. We’ll show the answer here." : "We couldn’t verify you as a creator. You can still host open plans and community activities."}</p>
        </section>
      ) : (
        <form
          className="panel"
          onSubmit={(event) => {
            event.preventDefault();
            actions.run({ type: "creator-apply", skill, about, agree }, { success: "Thanks. We’ll check your application." });
          }}
        >
          <h2>Apply</h2>
          <TextField label="What you’d teach or host" path="creator-skill" value={skill} maxLength={60} onValue={setSkill} />
          <WordsField label="Your experience with it" value={about} max={500} onValue={setAbout} hint="Links to your work help. Only the team reads this." />
          <CheckField checked={agree} onChange={setAgree}>I’m applying as an individual, and I’ll be clear about price and what’s included</CheckField>
          <button className="button" type="submit">Send application</button>
        </form>
      )}
    </div>
  );
}
