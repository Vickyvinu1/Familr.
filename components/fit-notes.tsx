"use client";

import { useState } from "react";
import { explainFit } from "@/lib/domain/fit";
import type { Outing, Plan } from "@/lib/domain/types";
import type { Explanation } from "@/lib/ai/explain";
import { useFamilr } from "./familr-provider";

export function FitNotes({ item, aiEnabled }: { item: Plan | Outing; aiEnabled: boolean }) {
  const { state } = useFamilr();
  const { suits, consider } = explainFit(state, state.preferences, item);
  return (
    <section className="fit">
      <h2>Is it for you?</h2>
      {suits.length || consider.length ? (
        <div className="fit-columns">
          {suits.length ? <div><h3>Why it could suit you</h3><ul>{suits.map((text) => <li key={text}>{text}</li>)}</ul></div> : null}
          {consider.length ? <div><h3>Worth weighing up</h3><ul>{consider.map((text) => <li key={text}>{text}</li>)}</ul></div> : null}
        </div>
      ) : (
        <p>Good for: {item.goodFor.charAt(0).toLowerCase()}{item.goodFor.slice(1)}. Choose an area, company or budget on Explore to see how it fits you.</p>
      )}
      {aiEnabled ? <AiExplanation key={`${item.id}-${JSON.stringify(state.preferences)}`} planId={item.id} /> : null}
    </section>
  );
}

type Status = { step: "idle" | "loading" | "failed" } | { step: "done"; explanation: Explanation };

function AiExplanation({ planId }: { planId: string }) {
  const { state } = useFamilr();
  const [status, setStatus] = useState<Status>({ step: "idle" });

  async function ask() {
    setStatus({ step: "loading" });
    try {
      const response = await fetch("/api/explain", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ planId, preferences: state.preferences }),
      });
      if (!response.ok) throw new Error();
      setStatus({ step: "done", explanation: await response.json() });
    } catch {
      setStatus({ step: "failed" });
    }
  }

  return (
    <div className="ai" aria-live="polite">
      {status.step === "done" ? (
        <>
          <p>{status.explanation.suits}</p>
          <p>{status.explanation.consider}</p>
          <p className="hint">Written by AI from this plan’s details and your choices. You decide.</p>
        </>
      ) : (
        <>
          <button type="button" className="button button-outline" disabled={status.step === "loading"} onClick={ask}>
            {status.step === "loading" ? "Thinking it through…" : "Talk me through it"}
          </button>
          <p className="hint">Asks an AI service, using this plan’s details and your choices. Your name isn’t sent.</p>
          {status.step === "failed" ? <p>We couldn’t get an explanation just now. The notes above still apply.</p> : null}
        </>
      )}
    </div>
  );
}
