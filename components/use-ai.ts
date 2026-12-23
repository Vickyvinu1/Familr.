"use client";

import { useEffect, useState } from "react";
import type { AiMode } from "@/lib/ai/openai";
import { getClient, LIVE } from "@/lib/live/client";
import { useFamilr } from "./familr-provider";

const token = async () => (await (await getClient()).auth.getSession()).data.session?.access_token;

/** Whether this visitor may use the AI, also while a signed-in member is practising. Everyone else gets ready-made words. */
export function useAi(ai: AiMode): { mode: AiMode; /** The AI is there, and signing in is all that’s missing */ needsSignIn: boolean; ask: <T>(path: string, body: object) => Promise<T | null> } {
  const { state } = useFamilr();
  /** Null until we know */
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const member = Boolean(state.member);
  useEffect(() => {
    if (LIVE && ai !== "off") void token().then((found) => setSignedIn(Boolean(found))).catch(() => setSignedIn(false));
    // Signing in happens without leaving the page, so look again when it’s done
  }, [ai, member]);
  const mode = signedIn ? ai : "off";
  return {
    mode,
    needsSignIn: LIVE && ai !== "off" && signedIn === false,
    /** Null while it’s off, and whenever there’s no answer to use */
    async ask<T>(path: string, body: object) {
      if (mode === "off") return null;
      try {
        const response = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${await token()}` }, body: JSON.stringify(body) });
        return response.ok ? ((await response.json()) as T) : null;
      } catch {
        return null;
      }
    },
  };
}
