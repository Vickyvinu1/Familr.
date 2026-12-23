"use client";

import Link from "next/link";
import { useState } from "react";
import { agree, CAN_MEASURE, hasAgreed } from "@/lib/live/measure";
import { ConfirmButton } from "./confirm-button";
import { CheckField } from "./fields";
import { useFamilr } from "./familr-provider";

export function Account() {
  const { state, actions } = useFamilr();
  if (!state.account) {
    return (
      <section className="account" id="account">
        <h2>Already a member?</h2>
        <button type="button" className="button button-outline" onClick={actions.signIn}>Sign in</button>
        {CAN_MEASURE ? <Measure /> : null}
        <Policies />
      </section>
    );
  }
  return (
    <section className="account" id="account">
      <h2>Your account</h2>
      <p>Signed in as {state.account.email}</p>
      <button type="button" className="button button-outline" onClick={actions.signOut}>Sign out</button>
      {CAN_MEASURE ? <Measure /> : null}
      <ConfirmButton
        question="Delete your account, your plans and your connections? This can’t be undone."
        confirmLabel="Delete everything"
        keepLabel="Keep my account"
        onConfirm={actions.deleteAccount}
      >
        Delete my account
      </ConfirmButton>
      <Policies />
    </section>
  );
}

const Policies = () => <div className="links"><Link href="/privacy">How we use your data</Link><Link href="/terms">Terms of use</Link></div>;

/** Off until someone turns it on, and kept in this browser */
function Measure() {
  const [on, setOn] = useState(hasAgreed);
  return (
    <div>
      <CheckField checked={on} onChange={(yes) => { agree(yes); setOn(yes); }}>Help improve familr by sharing which steps I use</CheckField>
      <p className="hint">Steps such as “searched” or “opened a plan”. Never what you write, what you eat or who you meet. It stays with familr, and goes after 180 days or when you delete your account.</p>
    </div>
  );
}
