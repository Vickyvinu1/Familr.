"use client";

import { useEffect, useRef, useState } from "react";
import type { Failure, Result } from "@/lib/domain/types";
import type { LiveStore } from "@/lib/live/store";

type Props = {
  /** Missing in the demo, which has no accounts */
  account?: LiveStore["account"];
  signedIn: boolean;
  /** Someone is part-way through something, and it continues afterwards */
  continues: boolean;
  onRegister: (name: string, adult: boolean) => Promise<Result>;
  /** An email is on its way, and may be opened in another tab */
  onSent: () => void;
  onClose: () => void;
};

/** Set when the sign-in emails carry a code. Supabase’s own emails only have a link. */
const HAS_CODE = Boolean(process.env.NEXT_PUBLIC_SIGN_IN_CODE);

/** Email, then the link or code in it, then a first name. The demo starts at the name. */
export function RegisterDialog({ account, signedIn, continues, onRegister, onSent, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [email, setEmail] = useState("");

  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  const close = () => dialog.current?.close();
  const step = !account || signedIn ? "name" : email ? "code" : "email";
  return (
    <dialog ref={dialog} className="sheet" aria-labelledby="register-title" onClose={onClose}>
      {step === "email" ? <EmailStep account={account!} onSent={(address) => { onSent(); setEmail(address); }} onCancel={close} continues={continues} /> : null}
      {step === "code" && !HAS_CODE ? <LinkStep email={email} onChangeEmail={() => setEmail("")} onCancel={close} /> : null}
      {step === "code" && HAS_CODE ? <CodeStep account={account!} email={email} onChangeEmail={() => setEmail("")} /> : null}
      {step === "name" ? <NameStep live={Boolean(account)} continues={continues} onRegister={onRegister} onCancel={close} /> : null}
    </dialog>
  );
}

/** Runs one request at a time and keeps the focus on what went wrong. */
function useSubmit(action: (data: FormData) => Promise<Failure | null>) {
  const [error, setError] = useState<Failure | null>(null);
  const [busy, setBusy] = useState(false);
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    setBusy(true);
    const problem = await action(new FormData(form));
    setBusy(false);
    setError(problem);
    if (problem?.field) form.querySelector<HTMLElement>(`[name="${problem.field}"]`)?.focus();
  }
  const field = (name: string) => ({
    name,
    id: `register-${name}`,
    "aria-invalid": error?.field === name,
    "aria-describedby": error?.field === name ? `register-${name}-error` : undefined,
  });
  const errorFor = (name: string) =>
    error?.field === name ? <p id={`register-${name}-error`} className="field-error">{error.message}</p> : null;
  return { submit, busy, field, errorFor, error };
}

type EmailProps = { account: LiveStore["account"]; continues: boolean; onSent: (email: string) => void; onCancel: () => void };

function EmailStep({ account, continues, onSent, onCancel }: EmailProps) {
  const { submit, busy, field, errorFor } = useSubmit(async (data) => {
    const email = String(data.get("email") ?? "").trim();
    if (!/^\S+@\S+\.\S+$/.test(email)) return { field: "email", message: "Enter an email address, like name@example.com." };
    const problem = await account.sendCode(email);
    if (problem) return { field: "email", message: problem };
    onSent(email);
    return null;
  });
  return (
    <form onSubmit={submit} noValidate className="stack">
      <h2 id="register-title">Sign in or join with your email</h2>
      <p className="muted">There’s no password. {continues ? "We’ll finish what you started right after this. " : ""}Other members never see your email.</p>
      <p className="muted">By joining you agree to the <a href="/terms" target="_blank">terms of use</a> and <a href="/privacy" target="_blank">how we use your data</a>.</p>
      <div className="field">
        <label htmlFor="register-email">Email</label>
        <input {...field("email")} type="email" autoComplete="email" inputMode="email" />
        {errorFor("email")}
      </div>
      <div className="actions">
        <button className="button" type="submit" aria-disabled={busy}>{busy ? "Sending…" : "Email me"}</button>
        <button className="button button-quiet" type="button" onClick={onCancel}>Not now</button>
      </div>
    </form>
  );
}

/** This page signs in by itself once the link has been opened in the same browser. */
function LinkStep({ email, onChangeEmail, onCancel }: { email: string; onChangeEmail: () => void; onCancel: () => void }) {
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => title.current?.focus(), []);
  return (
    <div className="stack">
      <h2 id="register-title" ref={title} tabIndex={-1}>Open the link we’ve emailed you</h2>
      <p>It’s on its way to {email}. Open it on this device, in this browser. A link opened on your phone signs in your phone, not this page.</p>
      <p className="muted">Nothing after a minute? Check your spam folder. The link works once, for an hour.</p>
      <div className="actions">
        <button className="button button-outline" type="button" onClick={onChangeEmail}>Send again or change email</button>
        <button className="button button-quiet" type="button" onClick={onCancel}>Close</button>
      </div>
    </div>
  );
}

function CodeStep({ account, email, onChangeEmail }: { account: LiveStore["account"]; email: string; onChangeEmail: () => void }) {
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => title.current?.focus(), []);
  const { submit, busy, field, errorFor } = useSubmit(async (data) => {
    const code = String(data.get("code") ?? "").replace(/\s/g, "");
    if (!/^\d{6,10}$/.test(code)) return { field: "code", message: "Enter the code from the email, numbers only." };
    const problem = await account.verifyCode(email, code);
    return problem ? { field: "code", message: problem } : null;
  });
  return (
    <form onSubmit={submit} noValidate className="stack">
      <h2 id="register-title" ref={title} tabIndex={-1}>Check your email</h2>
      <p>We’ve written to {email}. Open the link in that email in this browser, or type its code here.</p>
      <div className="field">
        <label htmlFor="register-code">Code</label>
        <input {...field("code")} autoComplete="one-time-code" inputMode="numeric" maxLength={12} />
        {errorFor("code")}
      </div>
      <div className="actions">
        <button className="button" type="submit" aria-disabled={busy}>{busy ? "Checking…" : "Continue"}</button>
        <button className="button button-quiet" type="button" onClick={onChangeEmail}>Use another email or send again</button>
      </div>
    </form>
  );
}

type NameProps = { live: boolean; continues: boolean; onRegister: Props["onRegister"]; onCancel: () => void };

function NameStep({ live, continues, onRegister, onCancel }: NameProps) {
  const title = useRef<HTMLHeadingElement>(null);
  // The steps before this one have just left the page, and the focus with them
  useEffect(() => {
    if (live) title.current?.focus();
  }, [live]);
  const { submit, busy, field, errorFor, error } = useSubmit(async (data) => {
    const result = await onRegister(String(data.get("name") ?? ""), data.get("adult") === "on");
    return result.ok ? null : result.error;
  });
  return (
    <form onSubmit={submit} noValidate className="stack">
      <h2 id="register-title" ref={title} tabIndex={-1}>What should people call you?</h2>
      <p className="muted">
        {continues ? "We’ll finish what you started right after this. " : ""}
        {live ? "People you join plans with see your first name. If you host or post, all members do." : "In this prototype your name stays in this browser."}
      </p>
      <div className="field">
        <label htmlFor="register-name">First name</label>
        <input {...field("name")} autoComplete="given-name" maxLength={40} />
        {errorFor("name")}
      </div>
      <div className="field">
        <label className="check">
          <input {...field("adult")} type="checkbox" />
          <span>I’m 18 or older</span>
        </label>
        {errorFor("adult")}
      </div>
      {error && !error.field ? <p className="field-error" role="alert">{error.message}</p> : null}
      <div className="actions">
        <button className="button" type="submit" aria-disabled={busy}>Continue</button>
        <button className="button button-quiet" type="button" onClick={onCancel}>Not now</button>
      </div>
    </form>
  );
}
