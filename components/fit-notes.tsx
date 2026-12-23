"use client";

import { useState } from "react";
import { explainFit, goodForLine, lookingFor } from "@/lib/domain/fit";
import type { Outing, Plan } from "@/lib/domain/types";
import type { Explanation } from "@/lib/ai/explain";
import type { GeminiMode } from "@/lib/ai/gemini";
import { useFamilr } from "./familr-provider";
import { WhyMe } from "./help";

export function FitNotes({ item, aiEnabled, ai }: { item: Plan | Outing; aiEnabled: boolean; ai: GeminiMode }) {
  const { state } = useFamilr();
  const looking = lookingFor(state);
  const { suits, consider } = explainFit(state, looking, item);
  return (
    <section className="fit">
      <h2>Is it for you?</h2>
      {suits.length || consider.length ? (
        <div className="fit-columns">
          {suits.length ? <div><h3>Why it could suit you</h3><ul>{suits.map((text) => <li key={text}>{text}</li>)}</ul></div> : null}
          {consider.length ? <div><h3>Worth weighing up</h3><ul>{consider.map((text) => <li key={text}>{text}</li>)}</ul></div> : null}
        </div>
      ) : (
        <p>{goodForLine(item)} Choose an area, company or budget on Explore to see how it fits you.</p>
      )}
      {aiEnabled ? <AiExplanation key={`${item.id}-${JSON.stringify(looking)}`} planId={item.id} /> : null}
      <WhyMe key={item.id} item={item} ai={ai} />
    </section>
  );
}

type Status = { step: "idle" | "loading" | "failed" } | { step: "done"; explanation: Explanation };

function AiExplanation({ planId }: { planId: string }) {
  const { state } = useFamilr();
  const { interests, locality, company, budget, availability } = lookingFor(state);
  const [status, setStatus] = useState<Status>({ step: "idle" });

  async function ask() {
    setStatus({ step: "loading" });
    try {
      const response = await fetch("/api/explain", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        // What someone eats stays here
        body: JSON.stringify({ planId, preferences: { interests, locality, company, budget, availability } }),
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
