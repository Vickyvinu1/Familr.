"use client";

import { useEffect, useRef, useState } from "react";
import type { Failure, Result } from "@/lib/domain/types";

type Props = { onRegister: (name: string, adult: boolean) => Result; onClose: () => void };

export function RegisterDialog({ onRegister, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState<Failure | null>(null);

  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const result = onRegister(String(data.get("name") ?? ""), data.get("adult") === "on");
    if (!result.ok) {
      setError(result.error);
      form.querySelector<HTMLElement>(`[name="${result.error.field}"]`)?.focus();
    }
  }

  return (
    <dialog ref={dialog} className="sheet" aria-labelledby="register-title" onClose={onClose}>
      <form onSubmit={submit} noValidate className="stack">
        <h2 id="register-title">What should people call you?</h2>
        <p className="muted">
          We’ll finish what you started right after this. In this prototype your name stays in this browser.
        </p>
        <div className="field">
          <label htmlFor="register-name">First name</label>
          <input
            id="register-name"
            name="name"
            autoComplete="given-name"
            maxLength={40}
            aria-invalid={error?.field === "name"}
            aria-describedby={error?.field === "name" ? "register-name-error" : undefined}
          />
          {error?.field === "name" ? <p id="register-name-error" className="field-error">{error.message}</p> : null}
        </div>
        <div className="field">
          <label className="check">
            <input
              type="checkbox"
              name="adult"
              aria-invalid={error?.field === "adult"}
              aria-describedby={error?.field === "adult" ? "register-adult-error" : undefined}
            />
            <span>I’m 18 or older</span>
          </label>
          {error?.field === "adult" ? <p id="register-adult-error" className="field-error">{error.message}</p> : null}
        </div>
        <div className="actions">
          <button className="button" type="submit">Continue</button>
          <button className="button button-quiet" type="button" onClick={() => dialog.current?.close()}>Not now</button>
        </div>
      </form>
    </dialog>
  );
}
