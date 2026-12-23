"use client";

import Link from "next/link";
import { DEMO_END } from "@/lib/demo/catalogue";
import { findStage } from "@/lib/domain/selectors";
import { formatDate, nextWeekday } from "@/lib/domain/time";
import { useFamilr } from "./familr-provider";

/** Lets whoever is running the demo move time along. It is not part of the product. */
export function DemoBar() {
  const { state, actions, meta } = useFamilr();
  const waiting = Object.keys(state.stages).filter((id) => state.stages[id] === "waitlisted");
  const next = nextWeekday(state.today, 1);

  if (meta.live) {
    // Set while the database holds made-up places, so nobody goes looking for them
    return process.env.NEXT_PUBLIC_SAMPLE_PLACES ? (
      <aside className="demo-bar" aria-label="About this preview">
        <p>Preview. The places to go alone are made up. Accounts and plans are real.</p>
      </aside>
    ) : null;
  }
  return (
    <aside className="demo-bar" aria-label="Prototype controls">
      <details>
        <summary>
          <span>Prototype with fictional people, places and plans.</span>{" "}
          <span className="demo-date">Today is {formatDate(state.today)}</span>
        </summary>
        <div className="demo-controls">
          {waiting.map((id) => (
            <button
              key={id}
              type="button"
              onClick={() =>
                actions.run({ type: "demo-release-place", stageId: id }, { success: "Someone dropped out, so a place has opened for you." })
              }
            >
              Open a place in {findStage(state, id)?.stage.title.toLowerCase()}
            </button>
          ))}
          {state.today < DEMO_END ? (
            <button type="button" onClick={() => actions.run({ type: "demo-advance" }, { success: `It’s now ${formatDate(next)}.` })}>
              Skip to {formatDate(next)}
            </button>
          ) : (
            <p>This is the last day of the demo.</p>
          )}
          <Link href="/desk">Open the safety desk</Link>
          <button type="button" onClick={actions.reset}>Start over</button>
        </div>
      </details>
    </aside>
  );
}
