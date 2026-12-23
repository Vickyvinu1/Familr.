"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { BUDGETS, COMPANY, INTERESTS, LOCALITIES, type Interest, type Preferences } from "@/lib/domain/types";
import { exploreHref } from "@/lib/preferences";
import { useFamilr } from "./familr-provider";
import { SelectField } from "./fields";

const WANTS: Record<Interest, string> = {
  badminton: "Playing badminton again",
  food: "Food that tastes familiar",
  walks: "A green place to walk",
  games: "Board games around a table",
};

export function WelcomeForm() {
  const router = useRouter();
  const { actions } = useFamilr();
  const [choices, setChoices] = useState<Preferences>({ interest: null, locality: null, company: "any", budget: "any" });
  const set = (change: Partial<Preferences>) => setChoices((current) => ({ ...current, ...change }));

  function show(preferences: Preferences) {
    actions.run({ type: "set-preferences", preferences });
    router.push(exploreHref(preferences));
  }

  return (
    <form
      className="stack"
      onSubmit={(event) => {
        event.preventDefault();
        show(choices);
      }}
    >
      <fieldset className="wants">
        <legend className="visually-hidden">What you’d like back in your week</legend>
        {(Object.keys(INTERESTS) as Interest[]).map((interest) => (
          <label key={interest} className="want">
            <input type="radio" name="interest" checked={choices.interest === interest} onChange={() => set({ interest })} />
            <span>{WANTS[interest]}</span>
          </label>
        ))}
      </fieldset>
      <details className="more-choices">
        <summary>Add your area, company or budget</summary>
        <div className="field-row">
          <SelectField label="Area" value={choices.locality ?? ""} options={LOCALITIES} empty="Anywhere" onChange={(value) => set({ locality: value || null })} />
          <SelectField label="Company" value={choices.company} options={COMPANY} onChange={(value) => set({ company: value || "any" })} />
          <SelectField label="Budget each time" value={choices.budget} options={BUDGETS} onChange={(value) => set({ budget: value || "any" })} />
        </div>
      </details>
      <div className="actions">
        <button className="button" type="submit">Show what fits</button>
        <button className="button button-quiet" type="button" onClick={() => show({ interest: null, locality: null, company: "any", budget: "any" })}>
          Skip and look around
        </button>
      </div>
    </form>
  );
}
