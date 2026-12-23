"use client";

import { useState } from "react";
import { REPORT_REASONS, type ReportKind, type ReportReason } from "@/lib/domain/social-types";
import { ConfirmButton } from "./confirm-button";
import { useFamilr } from "./familr-provider";
import { SelectField, WordsField } from "./fields";

type Props = { kind: ReportKind; id: string; label?: string };

/** Opens in place, so nobody loses the page they’re worried about. */
export function Report({ kind, id, label = "Report" }: Props) {
  const { actions, meta } = useFamilr();
  const [reason, setReason] = useState<ReportReason>("unsafe");
  const [details, setDetails] = useState("");
  const [sent, setSent] = useState(false);
  if (sent) return <p className="sent">Reported. Nobody you’ve reported is told it was you.</p>;
  return (
    <details className="more">
      <summary>{label}</summary>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          actions.run({ type: "report", kind, id, reason, details }, { success: "Your report is with the safety team.", onDone: () => setSent(true) });
        }}
      >
        <p>If you’re in danger, call 112 first. {meta.live ? "The safety team reads every report, but it isn’t an emergency service." : "In this prototype, reports go to the demo’s safety desk."}</p>
        <SelectField label="What’s wrong" value={reason} options={REPORT_REASONS} onChange={(value) => value && setReason(value)} />
        <WordsField label="Anything that helps us understand (optional)" value={details} max={1000} rows={3} onValue={setDetails} />
        <button className="button" type="submit">Send report</button>
      </form>
    </details>
  );
}

export function Block({ id, name }: { id: string; name: string }) {
  const { actions } = useFamilr();
  return (
    <ConfirmButton
      question={`Block ${name}? You won’t see each other’s posts or messages. We don’t tell them.`}
      confirmLabel={`Block ${name}`}
      keepLabel="Keep things as they are"
      onConfirm={() => actions.run({ type: "block", personId: id }, { success: `${name} is blocked. You can undo this in My Journey.` })}
    >
      Block {name}
    </ConfirmButton>
  );
}
