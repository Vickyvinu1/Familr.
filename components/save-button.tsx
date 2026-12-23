"use client";

import { BookmarkSimpleIcon } from "@phosphor-icons/react/dist/ssr/BookmarkSimple";
import { useFamilr } from "./familr-provider";

export function SaveButton({ id }: { id: string }) {
  const { state, actions } = useFamilr();
  const saved = state.saved.includes(id);
  return (
    <button
      type="button"
      className="button button-outline save"
      aria-pressed={saved}
      onClick={() => actions.run({ type: "toggle-saved", id }, { success: saved ? "Removed from saved." : "Saved to your Home page." })}
    >
      <BookmarkSimpleIcon size={20} weight={saved ? "fill" : "regular"} aria-hidden="true" />
      {saved ? "Saved" : "Save"}
    </button>
  );
}
