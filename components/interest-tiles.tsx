"use client";

import { INTERESTS, type Interest } from "@/lib/domain/types";
import { INTEREST_SCENES } from "@/lib/scenes";
import { Scene } from "./scene";

/** Interests to choose by picture, as many as someone likes. Choosing one again clears it. */
export function InterestTiles({ value, onToggle }: { value: Interest[]; onToggle: (interest: Interest) => void }) {
  return (
    <div className="tiles" role="group" aria-label="Choose by picture">
      {(Object.keys(INTERESTS) as Interest[]).map((interest) => (
        <button key={interest} type="button" className="tile" aria-pressed={value.includes(interest)} onClick={() => onToggle(interest)}>
          <Scene name={INTEREST_SCENES[interest]} sizes="(min-width: 768px) 16rem, 50vw" />
          <span>{INTERESTS[interest]}</span>
        </button>
      ))}
    </div>
  );
}
