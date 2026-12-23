"use client";

import { CUISINES, DIETS, FOOD_MODES, hasFoodChoice, type FoodChoice } from "@/lib/domain/food";
import { CheckGroup, SelectField } from "./fields";

export function FoodFields({ value, onChange }: { value: FoodChoice; onChange: (value: FoodChoice) => void }) {
  return (
    <div className="stack">
      <SelectField label="What kind of food" value={value.mode ?? ""} options={FOOD_MODES} empty="Anything" onChange={(mode) => onChange({ ...value, mode: mode || null })} />
      <CheckGroup label={value.mode === "home" ? "What tastes like home to you" : "Cuisines you’d enjoy"} options={CUISINES} value={value.cuisines} onChange={(cuisines) => onChange({ ...value, cuisines })} />
      <CheckGroup label="What you need from a place" options={DIETS} value={value.diets} onChange={(diets) => onChange({ ...value, diets })} />
      <p className="hint">Only you can see this, and it stays in this browser. We never guess it. Anything we don’t know about a place is shown separately, and we can’t promise food is safe for an allergy.</p>
      {hasFoodChoice(value) ? <button type="button" className="button button-quiet food-clear" onClick={() => onChange({ mode: null, cuisines: [], diets: [] })}>Clear food choices</button> : null}
    </div>
  );
}
