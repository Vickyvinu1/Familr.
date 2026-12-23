"use client";

import Link from "next/link";
import type { DeskDecision, DeskItem } from "@/lib/domain/social-types";
import { ConfirmButton } from "./confirm-button";
import { useFamilr } from "./familr-provider";
import { Loading } from "./loading";
import { formatWhen } from "./when";

const CHOICES: Record<DeskItem["item"], Array<[DeskDecision, string, string]>> = {
  report: [["dismiss", "No problem found", "Closed. Anything hidden is visible again."], ["remove", "Remove it", "Removed."], ["warn", "Remove and warn", "Removed, and the person is warned."], ["pause", "Remove and pause for 30 days", "Removed, and the account is paused for 30 days."]],
  appeal: [["uphold", "Keep the decision", "The decision stays."], ["lift", "Lift it", "Lifted."]],
  buddy: [["approve", "Approve", "They can see requests now."], ["decline", "Decline", "Declined."]],
  creator: [["approve", "Verify", "They’re a verified creator."], ["decline", "Decline", "Declined."]],
  community: [["approve", "Open it", "The community is open."], ["decline", "Decline", "Declined."]],
};

/** For the safety team. In the demo anyone can look, because everything in it is made up. */
export function Desk() {
  const { state, meta } = useFamilr();
  if (!meta.ready) return <Loading />;
  if (meta.live && !state.social.staff) {
    return (
      <div className="page narrow">
        <h1>This page is for the safety team</h1>
        <Link className="button" href="/home">Go to Home</Link>
      </div>
    );
  }
  const { desk } = state.social;
  return (
    <div className="page narrow">
      <h1>Safety desk</h1>
      <p className="lede">{meta.live ? "Every decision is recorded with your name. You can’t decide anything you’re part of." : "What the team would see. In the demo, you can play the reviewer. Everyone here is fictional."}</p>
      {desk.length ? <ul className="cards">{desk.map((item) => <Item key={`${item.item}-${item.id}`} item={item} />)}</ul> : <p>Nothing is waiting.</p>}
    </div>
  );
}

function Item({ item }: { item: DeskItem }) {
  const { actions } = useFamilr();
  return (
    <li>
      <h2>{item.title}</h2>
      <p className="muted">{item.about || "Someone who has left"}, {formatWhen(item.at)}{item.history ? `, ${item.history} earlier ${item.history === 1 ? "decision" : "decisions"} against them` : ""}</p>
      <p className="body">{item.text}</p>
      {item.details ? <p>Details: {item.details}</p> : null}
      <div className="actions">
        {CHOICES[item.item].map(([decision, label, success]) => (
          <ConfirmButton
            key={decision} question={`${label}, for “${item.title}”?`} confirmLabel={`Yes, ${label.charAt(0).toLowerCase()}${label.slice(1)}`} keepLabel="Not yet"
            onConfirm={() => actions.run({ type: "desk-decide", item: item.item, id: item.id, decision }, { success })}
          >
            {label}
          </ConfirmButton>
        ))}
      </div>
    </li>
  );
}
