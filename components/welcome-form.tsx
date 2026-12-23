"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { AVAILABILITY, BUDGETS, COMPANY, LOCALITIES, NO_PREFERENCES, type Preferences } from "@/lib/domain/types";
import { destination, FIRST_WANTS, MORE_WANTS, toggleWant, WANTS, wantsIn, type Want } from "@/lib/domain/wants";
import { isBlank } from "@/lib/preferences";
import { useFamilr } from "./familr-provider";
import { SelectField } from "./fields";
import { FoodFields } from "./food-fields";

export function WelcomeForm() {
  const router = useRouter();
  const { state, actions } = useFamilr();
  // What someone told us before stays until they change it here
  const [edited, setEdited] = useState<Preferences | null>(null);
  const choices = edited ?? state.preferences;
  const set = (change: Partial<Preferences>) => setEdited({ ...choices, ...change });
  const chosen = wantsIn(choices);
  const options = (wants: Want[]) => wants.map((want) => (
    <label key={want} className="want">
      <input type="checkbox" checked={chosen.includes(want)} onChange={() => setEdited(toggleWant(choices, want))} />
      <span>{WANTS[want]}</span>
    </label>
  ));

  return (
    <form
      className="stack"
      onSubmit={(event) => {
        event.preventDefault();
        actions.run({ type: "set-preferences", preferences: choices });
        actions.track("onboarding_completed", { surface: "welcome", category: choices.interests.length === 1 ? choices.interests[0]! : choices.interests.length ? "several" : "any" });
        router.push(destination(choices));
      }}
    >
      <fieldset className="wants">
        <legend className="visually-hidden">What you’d like back in your week. Choose as many as you like.</legend>
        {options(FIRST_WANTS)}
      </fieldset>
      <details className="more-choices" open={MORE_WANTS.some((want) => wantsIn(state.preferences).includes(want)) || undefined}>
        <summary>More to choose from</summary>
        <fieldset className="wants">
          <legend className="visually-hidden">More you’d like back in your week. Choose as many as you like.</legend>
          {options(MORE_WANTS)}
        </fieldset>
      </details>
      <details className="more-choices">
        <summary>Add your area, company or budget</summary>
        <div className="field-row">
          <SelectField label="Area" value={choices.locality ?? ""} options={LOCALITIES} empty="Anywhere" onChange={(value) => set({ locality: value || null })} />
          <SelectField label="Company" value={choices.company} options={COMPANY} onChange={(value) => set({ company: value || "any" })} />
          <SelectField label="Budget each time" value={choices.budget} options={BUDGETS} onChange={(value) => set({ budget: value || "any" })} />
          <SelectField label="When you’re free" value={choices.availability} options={AVAILABILITY} onChange={(value) => set({ availability: value || "any" })} />
        </div>
      </details>
      {choices.interests.includes("food") ? (
        <details className="more-choices">
          <summary>Say what kind of food</summary>
          <FoodFields value={choices.food} onChange={(food) => set({ food })} />
        </details>
      ) : null}
      <div className="actions">
        <button className="button" type="submit">Show what fits</button>
        <button
          className="button button-quiet"
          type="button"
          onClick={() => {
            // Looking around doesn’t undo what someone told us before
            actions.run({ type: "set-search", preferences: NO_PREFERENCES });
            actions.track("onboarding_skipped", { surface: "welcome" });
            router.push("/explore");
          }}
        >
          Skip and look around
        </button>
        {isBlank(choices) ? null : <button className="button button-quiet" type="button" onClick={() => { setEdited(NO_PREFERENCES); actions.run({ type: "set-preferences", preferences: NO_PREFERENCES }); }}>Clear my choices</button>}
      </div>
    </form>
  );
}
