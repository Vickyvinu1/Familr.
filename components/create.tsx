"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { demandTotals, SLOTS } from "@/lib/domain/demand";
import { attended, findPlan } from "@/lib/domain/selectors";
import { formatDate, formatRange } from "@/lib/domain/time";
import { transition } from "@/lib/domain/transition";
import { INTERESTS, LOCALITIES, type Cost, type Failure } from "@/lib/domain/types";
import { blankForm, breakfastAfter, repeatForm, toDraft, type PlanForm, type StageForm } from "@/lib/plan-form";
import { useFamilr } from "./familr-provider";
import { SelectField, TextField } from "./fields";
import { Loading } from "./loading";
import { costText } from "./previews";

const FORMATS = { "open-plan": "Open plan, for company this once", community: "Community activity, something regular" };
const COST_KINDS: Record<Cost["kind"], string> = { free: "Free", share: "Split the actual cost", venue: "Everyone pays the venue" };

export function Create() {
  const { state, meta } = useFamilr();
  const repeatId = useSearchParams().get("repeat");
  if (!meta.ready) return <Loading />;
  const source = repeatId ? findPlan(state, repeatId) : undefined;
  const repeating = source && attended(state, source) ? source : undefined;
  return <CreateForm key={repeating?.id ?? "new"} initial={repeating ? repeatForm(state.today, repeating) : blankForm(state.today)} repeating={Boolean(repeating)} />;
}

function CreateForm({ initial, repeating }: { initial: PlanForm; repeating: boolean }) {
  const { state, actions, meta } = useFamilr();
  const router = useRouter();
  const [form, setForm] = useState(initial);
  const [error, setError] = useState<Failure | null>(null);
  const [previewing, setPreviewing] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const previewTitle = useRef<HTMLHeadingElement>(null);
  const set = (change: Partial<PlanForm>) => setForm((current) => ({ ...current, ...change }));
  const draft = toDraft(form);

  useEffect(() => {
    if (previewing) previewTitle.current?.focus();
  }, [previewing]);
  useEffect(() => {
    if (error?.field) document.getElementById(error.field)?.focus();
  }, [error]);

  function preview(event: React.FormEvent) {
    event.preventDefault();
    const check = transition({ ...state, member: state.member ?? { name: "Guest" } }, { type: "publish", draft });
    setError(check.ok ? null : check.error);
    setPreviewing(check.ok);
  }

  if (previewing) {
    return (
      <div className="page narrow">
        <h1 ref={previewTitle} tabIndex={-1}>Check it before you publish</h1>
        <section className="panel">
          <h2>{draft.title}</h2>
          <p>{FORMATS[draft.format]}, {LOCALITIES[draft.locality]}</p>
          {draft.stages.map((stage, index) => (
            <div key={index} className="stage">
              <h3>{stage.title}{index ? " (optional)" : ""}</h3>
              <p>{formatDate(stage.date)}, {formatRange(stage.start, stage.end)}<br />{stage.venue}<br />{costText(stage.cost)}<br />Up to {stage.capacity} people, including you</p>
            </div>
          ))}
        </section>
        <p>{meta.live ? "Anyone can see this plan on Explore. Your first name is shown to members only." : "Members will see your first name and this plan on Explore. In this prototype it stays in your browser."}</p>
        <div className="actions">
          <button
            type="button"
            className="button"
            onClick={() =>
              actions.run({ type: "publish", draft }, {
                success: "Your plan is published.",
                onDone: (next) => router.push(`/plans/${next.published.at(-1)!.id}`),
              })
            }
          >
            Publish plan
          </button>
          <button type="button" className="button button-quiet" onClick={() => setPreviewing(false)}>Keep editing</button>
        </div>
      </div>
    );
  }

  return (
    <div className="page narrow">
      <h1>{repeating ? "Same again?" : "Make a plan others can join"}</h1>
      <p className="lede">
        {repeating ? "We’ve copied the details to next week. Change anything you like, or leave it." : "Keep it small and specific. You can share real costs, but not make a profit."}
      </p>
      {repeating ? null : (
        <Demand
          onUse={(interest, locality, slot) => {
            setForm(blankForm(state.today, interest, locality, slot));
            setError(null);
            formRef.current?.querySelector<HTMLInputElement>("#title")?.focus();
          }}
        />
      )}
      <form ref={formRef} onSubmit={preview} noValidate className="stack">
        {error && !error.field ? <p className="field-error" role="alert">{error.message}</p> : null}
        <TextField label="Title" path="title" error={error} value={form.title} maxLength={80} placeholder="Easy doubles for beginners…" onValue={(title) => set({ title })} />
        <div className="field-row">
          <SelectField label="Activity" value={form.interest} options={INTERESTS} onChange={(value) => value && set({ interest: value })} />
          <SelectField label="Area" value={form.locality} options={LOCALITIES} onChange={(value) => value && set({ locality: value })} />
        </div>
        <SelectField
          label="Kind of plan" value={form.format} options={FORMATS}
          onChange={(value) => value && set({ format: value })}
          hint="Paid experiences need a verified host, which this version doesn’t have."
        />
        <StageFields index={0} stage={form.first} error={error} onChange={(first) => set({ first })} />
        {form.second ? (
          <>
            <StageFields index={1} stage={form.second} error={error} onChange={(second) => set({ second })} />
            <button type="button" className="button button-quiet" onClick={() => set({ second: null })}>Remove the second part</button>
          </>
        ) : (
          <button type="button" className="button button-outline" onClick={() => set({ second: breakfastAfter(form.first) })}>Add an optional second part</button>
        )}
        <div className="actions"><button className="button" type="submit">Preview plan</button></div>
      </form>
    </div>
  );
}

type StageFieldsProps = { index: number; stage: StageForm; error: Failure | null; onChange: (stage: StageForm) => void };

function StageFields({ index, stage, error, onChange }: StageFieldsProps) {
  const at = (name: string) => `stages.${index}.${name}`;
  const text = (name: keyof StageForm) => ({
    path: at(name),
    error,
    value: stage[name],
    onValue: (value: string) => onChange({ ...stage, [name]: value }),
  });
  return (
    <fieldset className="stage-fields">
      <legend>{index ? "Second part, joined separately" : "When and where"}</legend>
      <TextField label="What it is" {...text("title")} maxLength={40} />
      <div className="field-row">
        <TextField label="Date" type="date" {...text("date")} />
        <TextField label="Starts" type="time" {...text("start")} />
        <TextField label="Ends" type="time" {...text("end")} />
      </div>
      <TextField label="Where to meet" {...text("venue")} maxLength={80} placeholder="The main gate, near the ticket window…" hint="Choose a public place." />
      <div className="field-row">
        <SelectField label="Cost" value={stage.costKind} options={COST_KINDS} onChange={(value) => value && onChange({ ...stage, costKind: value })} />
        {stage.costKind === "free" ? null : (
          <TextField label="Amount each, in ₹" inputMode="numeric" {...text("amount")} path={at("cost")} />
        )}
        <TextField label="People, including you" inputMode="numeric" {...text("capacity")} />
      </div>
    </fieldset>
  );
}

type DemandProps = { onUse: (interest: keyof typeof INTERESTS, locality: keyof typeof LOCALITIES, slot: keyof typeof SLOTS) => void };

function Demand({ onUse }: DemandProps) {
  const { state } = useFamilr();
  if (demandTotals(state).length === 0) return null;
  return (
    <section className="panel panel-sage">
      <h2>What people are asking for</h2>
      <p>Totals only. Nobody here has booked anything.</p>
      <ul className="demand">
        {demandTotals(state).map(({ interest, locality, slot, label }) => (
          <li key={`${interest}-${locality}-${slot}`}>
            <p><strong>{label}</strong><br />{INTERESTS[interest]} in {LOCALITIES[locality]}, {SLOTS[slot]}</p>
            <button
              type="button"
              className="button button-outline"
              aria-label={`Start a ${INTERESTS[interest].toLowerCase()} plan in ${LOCALITIES[locality]}`}
              onClick={() => onUse(interest, locality, slot)}
            >
              Start this
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
