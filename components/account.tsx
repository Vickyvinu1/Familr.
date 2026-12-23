"use client";

import { ConfirmButton } from "./confirm-button";
import { useFamilr } from "./familr-provider";

export function Account() {
  const { state, actions } = useFamilr();
  if (!state.account) {
    return (
      <section className="account" id="account">
        <h2>Already a member?</h2>
        <button type="button" className="button button-outline" onClick={actions.signIn}>Sign in</button>
      </section>
    );
  }
  return (
    <section className="account" id="account">
      <h2>Your account</h2>
      <p>Signed in as {state.account.email}</p>
      <button type="button" className="button button-outline" onClick={actions.signOut}>Sign out</button>
      <ConfirmButton
        question="Delete your account, your plans and your connections? This can’t be undone."
        confirmLabel="Delete everything"
        keepLabel="Keep my account"
        onConfirm={actions.deleteAccount}
      >
        Delete my account
      </ConfirmButton>
    </section>
  );
}
