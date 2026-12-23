"use client";

import { useEffect, useState } from "react";
import type { AiMode } from "@/lib/ai/openai";
import { getClient, LIVE } from "@/lib/live/client";

const token = async () => (await (await getClient()).auth.getSession()).data.session?.access_token;

/** Whether this visitor may use the AI, also while a signed-in member is practising. Everyone else gets ready-made words. */
export function useAi(ai: AiMode): { mode: AiMode; ask: <T>(path: string, body: object) => Promise<T | null> } {
  const [signedIn, setSignedIn] = useState(false);
  useEffect(() => {
    if (LIVE && ai !== "off") void token().then((found) => setSignedIn(Boolean(found))).catch(() => {});
  }, [ai]);
  const mode = signedIn ? ai : "off";
  return {
    mode,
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
