"use client";

import { useEffect, useRef, useState } from "react";
import { googleHref } from "@/lib/domain/places";
import type { MapsConfig } from "@/lib/maps/config";
import { loadGoogle, placeCard } from "@/lib/maps/google";

/** Name, address, rating and hours, fetched from Google each time because we don’t keep them. */
export function GooglePlace({ id, maps }: { id: string; maps: MapsConfig | null }) {
  const box = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "failed">("loading");
  const key = maps?.key;
  useEffect(() => {
    const here = box.current;
    if (!key || !here) return;
    let stopped = false;
    const fail = () => { if (!stopped) setStatus("failed"); };
    setStatus("loading");
    loadGoogle(key, fail).then(() => { if (!stopped) here.replaceChildren(placeCard(id, () => { if (!stopped) setStatus("ready"); }, fail)); }).catch(fail);
    return () => { stopped = true; here.replaceChildren(); };
  }, [id, key]);
  const missing = !maps || status === "failed";
  return (
    <div className="google-place">
      {maps ? <div ref={box} hidden={status === "failed"} /> : null}
      {maps && status === "loading" ? <p className="muted">Asking Google about this place…</p> : null}
      {missing ? <p>We can’t show Google’s details here right now. <a href={googleHref(id)} target="_blank" rel="noreferrer">Open it on Google Maps</a></p> : null}
    </div>
  );
}
