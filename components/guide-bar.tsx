"use client";

import { SignpostIcon } from "@phosphor-icons/react/dist/ssr/Signpost";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { nextStep, shortcut, steps } from "@/lib/domain/guide";
import { useFamilr } from "./familr-provider";

/** The next step, on every page while someone is being shown around. It moves on by itself when they’ve done it. */
export function GuideBar() {
  const { state, actions, meta } = useFamilr();
  const path = usePathname();
  // The start page shows all the steps already
  if (!meta.ready || !state.guide?.on || path === "/start") return null;
  const all = steps(state);
  const step = nextStep(state);
  const close = <button type="button" className="button button-quiet" onClick={() => actions.run({ type: "guide", on: false }, { success: "Guide closed. “Show me how familr works” on Home brings it back." })}>Close the guide</button>;
  if (!step) {
    return (
      <aside className="guide-bar" aria-label="Guide">
        <div className="guide-inner guide-end">
          <p><strong>That’s the whole of familr.</strong> {state.practice ? "You’ve been through it once, so the real thing will feel familiar." : "From here it’s yours."}</p>
          <div className="actions"><Link className="button button-outline" href="/start">See what you did</Link>{close}</div>
        </div>
      </aside>
    );
  }
  const quick = shortcut(state, step);
  return (
    <aside className="guide-bar" aria-label="Guide">
      {/* A new step starts closed, except on Home, where people look for what’s next */}
      <details key={`${step.id}${path === "/home"}`} open={path === "/home" || undefined} className="guide-inner">
        <summary>
          <SignpostIcon size={20} weight="duotone" aria-hidden="true" />
          <span aria-live="polite"><span className="guide-count">Step {all.findIndex(({ id }) => id === step.id) + 1} of {all.length}</span> <strong>{step.title}</strong></span>
        </summary>
        <div className="guide-body">
          <p>{step.why} {step.how}</p>
          <div className="actions">
            {quick ? <button type="button" className="button" onClick={() => actions.run(quick.command, { success: quick.success })}>{quick.label}</button> : null}
            <Link className={quick ? "button button-outline" : "button"} href={step.href}>{step.link}</Link>
            <button type="button" className="button button-quiet" onClick={() => actions.run({ type: "guide-skip", step: step.id })}>Skip this step</button>
            <Link className="button button-quiet" href="/start#ask">Ask a question</Link>
            {close}
          </div>
        </div>
      </details>
    </aside>
  );
}
