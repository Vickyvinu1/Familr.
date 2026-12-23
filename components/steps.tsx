import type { Icon } from "@phosphor-icons/react";

/** How something works, in a few pictures joined by a path */
export function Steps({ steps }: { steps: Array<[Icon, title: string, detail: string]> }) {
  return (
    <ol className="steps">
      {steps.map(([Picture, title, detail]) => (
        <li key={title}><span className="step-icon"><Picture size={32} weight="duotone" aria-hidden="true" /></span><div><strong>{title}</strong><p className="muted">{detail}</p></div></li>
      ))}
    </ol>
  );
}
