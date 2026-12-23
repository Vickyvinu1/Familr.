"use client";

import Link from "next/link";
import { useState } from "react";
import { contributions, usableCredits } from "@/lib/domain/social";
import { RULES } from "@/lib/domain/social-types";
import { formatShortDate } from "@/lib/domain/time";
import type { SceneName } from "@/lib/scenes";
import { useFamilr } from "./familr-provider";
import { TextField } from "./fields";
import { Loading } from "./loading";
import { PageHead, Scene } from "./scene";

const benefitScene = (title: string): SceneName =>
  /coffee|chai|tea/i.test(title) ? "filter-coffee" : /book/i.test(title) ? "bookshop" : /court|racket|badminton/i.test(title) ? "racket-close" : /game/i.test(title) ? "games-night" : /meal|lunch|dosa|breakfast/i.test(title) ? "dosa" : "rewards";

export function Rewards() {
  const { state, actions, meta } = useFamilr();
  const [amount, setAmount] = useState("10");
  if (!meta.ready) return <Loading />;
  const { awards, benefits, redemptions, pool, poolOpen, creator, buddy } = state.social;
  const credits = usableCredits(state);
  const next = awards.filter((award) => award.left > 0 && award.expiresOn && award.expiresOn >= state.today).sort((a, b) => a.expiresOn!.localeCompare(b.expiresOn!))[0];
  const helped = contributions(state.social);
  return (
    <div className="page narrow">
      <PageHead scene="rewards" title={credits ? `You have ${credits} credits` : "Credits come from taking part and helping"}>
        <p className="lede">{next ? `${next.left} of them expire on ${formatShortDate(next.expiresOn!)}. ` : ""}They can’t be bought and aren’t worth money.</p>
        {credits ? <span className="coins" aria-hidden="true">{Array.from({ length: Math.min(20, Math.ceil(credits / 10)) }, (_, index) => <i key={index}>{Math.min(10, credits - index * 10)}</i>)}</span> : null}
      </PageHead>

      <section>
        <h2>Use them</h2>
        {benefits.length ? (
          <ul className="cards">
            {benefits.map((benefit) => (
              <li key={benefit.id} className="community-row">
                <Scene name={benefitScene(benefit.title)} sizes="9rem" />
                <div>
                <h3>{benefit.title}</h3>
                <p className="muted">Paid for by {benefit.partner}. {benefit.credits} credits, {benefit.left} left</p>
                <p>{benefit.detail}</p>
                <div className="actions">
                  <button type="button" className="button" aria-disabled={credits < benefit.credits} onClick={() => actions.run({ type: "redeem", benefitId: benefit.id, fromPool: false }, { success: "It’s yours. The code is below." })}>Use {benefit.credits} credits</button>
                  {poolOpen && pool >= benefit.credits ? <button type="button" className="button button-outline" onClick={() => actions.run({ type: "redeem", benefitId: benefit.id, fromPool: true }, { success: "It’s yours, thanks to other members. The code is below." })}>Use Pay It Forward</button> : null}
                </div>
                </div>
              </li>
            ))}
          </ul>
        ) : <p>There’s nothing to use credits on yet. Local partners will pay for these, and we’re still finding them.</p>}
      </section>

      <section>
        <h2>How you earn them</h2>
        <ul className="stack">
          <li><strong>Helping counts the same, however you do it.</strong> Hosting a plan people came to, giving an answer someone found helpful, or helping as a City Buddy each earn {RULES.contributionCredits} credits, up to {RULES.creditedPerWeek} times a week.</li>
          <li><strong>Taking part earns credits at milestones.</strong> You get {RULES.milestoneCredits} after your {new Intl.ListFormat("en-IN").format(RULES.milestones.map((goal) => (goal === 1 ? "1st" : `${goal}th`)))} shared activity.</li>
          <li><strong>Credits last {RULES.creditDays} days.</strong> The ones that expire first are used first. Your experience points never expire.</li>
        </ul>
      </section>

      {redemptions.length ? (
        <section>
          <h2>Your codes</h2>
          <ul className="simple-list">{redemptions.map((each) => <li key={each.id}><strong>{each.code}</strong> {each.title} at {each.partner} <span className="muted">{formatShortDate(each.on)}</span></li>)}</ul>
          {meta.live ? null : <p className="hint">These codes are made up and don’t work anywhere.</p>}
        </section>
      ) : null}

      <section className="panel panel-butter">
        <h2>Pay It Forward</h2>
        <p>Members have set aside {pool} credits for people in their first {RULES.newMemberDays} days here. {poolOpen ? "You can use them once a month." : ""}</p>
        {credits ? (
          <form
            className="stack"
            onSubmit={(event) => {
              event.preventDefault();
              actions.run({ type: "donate", credits: Number(amount) }, { success: "Thank you. Someone new will feel this." });
            }}
          >
            <TextField label="Credits to give" path="donate" inputMode="numeric" value={amount} onValue={setAmount} />
            <button className="button button-outline" type="submit">Give credits</button>
          </form>
        ) : <p>When you have credits, you can add some of yours.</p>}
      </section>

      <section>
        <h2>What opens up</h2>
        <ul className="stack">
          <li><strong>Suggest a community.</strong> {helped >= RULES.contributionsToPropose ? <Link href="/community">You can do this now</Link> : `After ${RULES.contributionsToPropose} contributions. You have ${helped}.`}</li>
          <li><strong>Help as a City Buddy.</strong> <Link href="/buddy">{buddy ? "See your requests" : "Apply any time"}</Link>. We check each person, so credits don’t speed it up.</li>
          <li><strong>Host paid experiences.</strong> <Link href="/creator">{creator ? "See your application" : "Apply to be a creator"}</Link>. This also needs a check.</li>
        </ul>
      </section>
    </div>
  );
}
