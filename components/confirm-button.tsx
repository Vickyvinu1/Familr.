"use client";

import { useState } from "react";

type Props = { children: React.ReactNode; question: string; confirmLabel: string; keepLabel: string; onConfirm: () => void };

/** Asks once, in place, before something is given up. */
export function ConfirmButton({ children, question, confirmLabel, keepLabel, onConfirm }: Props) {
  const [asking, setAsking] = useState(false);
  if (!asking) {
    return <button type="button" className="button button-quiet" onClick={() => setAsking(true)}>{children}</button>;
  }
  return (
    <div className="confirm" role="group" aria-label={question}>
      <p>{question}</p>
      <div className="actions">
        <button type="button" className="button button-danger" autoFocus onClick={onConfirm}>{confirmLabel}</button>
        <button type="button" className="button button-quiet" onClick={() => setAsking(false)}>{keepLabel}</button>
      </div>
    </div>
  );
}
