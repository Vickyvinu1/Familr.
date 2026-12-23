"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { demandTotals, SLOTS } from "@/lib/domain/demand";
import { LEVELS, levelText, VENUE_STATUS } from "@/lib/domain/details";
import { CUISINES } from "@/lib/domain/food";
import { attended, byStart, findPlan } from "@/lib/domain/selectors";
import { formatDate, formatRange } from "@/lib/domain/time";
import { transition } from "@/lib/domain/transition";
import { INTERESTS, LOCALITIES, type Cost, type Failure, type Plan, type PlanDraft, type State } from "@/lib/domain/types";
import { dropDraft, readDraft } from "@/lib/drafts";
import { readDemand } from "@/lib/preferences";
import { blankForm, breakfastAfter, repeatForm, toDraft, type DetailsForm, type PlanForm, type StageForm } from "@/lib/plan-form";
import { INTEREST_SCENES, sceneFor } from "@/lib/scenes";
import { useFamilr } from "./familr-provider";
import { SelectField, TextField } from "./fields";
import { Loading } from "./loading";
import { PageHead, Scene } from "./scene";
import { costText } from "./previews";

const FORMATS: Record<Plan["format"], string> = { "open-plan": "Open plan, for company this once", community: "Community activity, something regular", paid: "Paid experience, at your price" };
const COST_KINDS: Record<Exclude<Cost["kind"], "price">, string> = { free: "Free", share: "Split the actual cost", venue: "Everyone pays the venue" };

const WEEKS = { "1": "Just once", "2": "Two weeks running", "3": "Three weeks running", "4": "Four weeks running" };

/** The first plan that wasn’t there before, since a repeat publishes several */
const newPlan = (before: State, after: State) => {
  const known = new Set(before.published.map(({ id }) => id));
  const added = after.published.filter(({ id }) => !known.has(id)).sort(byStart);
  return (added[0] ?? after.published.at(-1)!).id;
};

export function Create() {
  const { state, meta } = useFamilr();
  const params = useSearchParams();
  const repeatId = params.get("repeat");
  const circleId = params.get("circle");
  if (!meta.ready) return <Loading />;
  const source = repeatId ? findPlan(state, repeatId) : undefined;
  const repeating = source && attended(state, source) ? source : undefined;
  const wanted = readDemand(params);
  const base = repeating ? repeatForm(state.today, repeating) : wanted ? { ...blankForm(state.today, wanted.interest, wanted.locality, wanted.slot), title: readDraft("create") } : blankForm(state.today);
  const inCircle = (id: string | null) => state.social.circles.some((circle) => circle.id === id && circle.status === "joined");
  const initial = { ...base, circleId: inCircle(circleId) ? circleId! : inCircle(base.circleId) ? base.circleId : "" };
  return <CreateForm key={repeating?.id ?? (wanted ? `${wanted.interest}-${wanted.locality}-${wanted.slot}` : "new")} initial={initial} repeating={Boolean(repeating)} />;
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
  const { creator, paidOpen } = state.social;
  const canCharge = creator?.status === "approved" && paidOpen;
  const { paid: paidFormat, ...freeFormats } = FORMATS;
  const formats: Partial<typeof FORMATS> = canCharge ? { ...freeFormats, paid: paidFormat } : freeFormats;
  const circles = state.social.circles.filter(({ status }) => status === "joined");
  const circle = circles.find(({ id }) => id === draft.circleId);
  const weeks = draft.weeks ?? 1;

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
          <Scene name={sceneFor({ id: "new", title: draft.title, interest: draft.interest, stages: draft.stages as unknown as Plan["stages"] })} className="detail-art" sizes="(min-width: 768px) 40rem, 100vw" />
          <h2>{draft.title}</h2>
          <p>{FORMATS[draft.format]}, {LOCALITIES[draft.locality]}</p>
          {draft.stages.map((stage, index) => (
            <div key={index} className="stage">
              <h3>{stage.title}{index ? " (optional)" : ""}</h3>
              <p>{formatDate(stage.date)}, {formatRange(stage.start, stage.end)}<br />{stage.venue}<br />{stage.venueStatus ? VENUE_STATUS[stage.venueStatus] : "You haven’t said if the venue is booked"}<br />{costText(stage.cost)}<br />Up to {stage.capacity} people, including you{draft.freePlaces ? `, with ${draft.freePlaces} free` : ""}</p>
            </div>
          ))}
          <DetailsPreview draft={draft} />
          {weeks > 1 ? <p>Repeats every week, {weeks} times in all. People join each one separately.</p> : null}
        </section>
        <p>{circle ? `Only people in ${circle.name} can see this plan.` : meta.live ? "Anyone can see this plan on Explore. Your first name is shown to members only." : "Members will see your first name and this plan on Explore. In this prototype it stays in your browser."}</p>
        <div className="actions">
          <button
            type="button"
            className="button"
            onClick={() =>
              actions.run({ type: "publish", draft }, {
                success: "Your plan is published.",
                onDone: (next) => { dropDraft("create"); router.push(`/plans/${newPlan(state, next)}`); },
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
      <PageHead scene={repeating ? "coffee-friends" : "create"} title={repeating ? "Same again?" : "Make a plan others can join"}>
        <p className="lede">
        {repeating ? "We’ve copied the details to next week. Change anything you like, or leave it." : "Keep it small and specific. You can share real costs, but not make a profit."}
      </p>
      </PageHead>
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
          label="Kind of plan" value={form.format} options={formats as typeof FORMATS}
          onChange={(value) => value && set({ format: value })}
          hint={canCharge ? "Only a paid experience can earn you money. Other plans split real costs." : undefined}
        />
        {canCharge ? null : <p className="hint">Good at something? <Link href="/creator">Verified creators can charge for it</Link>.</p>}
        {circles.length && form.format !== "paid" ? (
          <SelectField label="Who can join" value={form.circleId} options={Object.fromEntries(circles.map(({ id, name }) => [id, `Only ${name}`]))} empty="Anyone on familr" onChange={(value) => set({ circleId: value })} />
        ) : null}
        <StageFields index={0} paid={form.format === "paid"} stage={form.first} error={error} onChange={(first) => set({ first })} />
        {form.second ? (
          <>
            <StageFields index={1} paid={form.format === "paid"} stage={form.second} error={error} onChange={(second) => set({ second })} />
            <button type="button" className="button button-quiet" onClick={() => set({ second: null })}>Remove the second part</button>
          </>
        ) : (
          <button type="button" className="button button-outline" onClick={() => set({ second: breakfastAfter(form.first) })}>Add an optional second part</button>
        )}
        <ForFirstTimers interest={form.interest} value={form.details} error={error} onChange={(details) => set({ details })} />
        <div className="field-row">
          <SelectField label="Repeat it" value={form.weeks} options={WEEKS} onChange={(value) => value && set({ weeks: value })} hint="All dates have to fall in the next four weeks." />
          {form.format === "paid" ? <TextField label="Free places to give away" path="freePlaces" inputMode="numeric" error={error} value={form.freePlaces} onValue={(freePlaces) => set({ freePlaces })} hint="For people the price would keep away." /> : null}
        </div>
        <div className="actions"><button className="button" type="submit">Preview plan</button></div>
      </form>
    </div>
  );
}

type StageFieldsProps = { index: number; paid: boolean; stage: StageForm; error: Failure | null; onChange: (stage: StageForm) => void };

function StageFields({ index, paid, stage, error, onChange }: StageFieldsProps) {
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
      <TextField label="Where to meet" {...text("venue")} maxLength={80} placeholder="The main gate, near the ticket window…" hint="Choose a public place, never a home address." />
      <SelectField label="Is it booked?" value={stage.venueStatus} options={VENUE_STATUS} empty="I’ll say later" onChange={(venueStatus) => onChange({ ...stage, venueStatus })} />
      <div className="field-row">
        {paid ? null : <SelectField label="Cost" value={stage.costKind as keyof typeof COST_KINDS} options={COST_KINDS} onChange={(value) => value && onChange({ ...stage, costKind: value })} />}
        {!paid && stage.costKind === "free" ? null : (
          <TextField label={paid ? "Your price each, in ₹" : "Amount each, in ₹"} inputMode="numeric" {...text("amount")} path={at("cost")} />
        )}
        <TextField label="People, including you" inputMode="numeric" {...text("capacity")} />
      </div>
    </fieldset>
  );
}

const FIRST_TIMERS = { yes: "New people are welcome", no: "Better with some experience" };

function ForFirstTimers({ interest, value, error, onChange }: { interest: PlanForm["interest"]; value: DetailsForm; error: Failure | null; onChange: (value: DetailsForm) => void }) {
  const levels = LEVELS[interest];
  const text = (name: "bring" | "landmark" | "access") => ({ path: name, error, value: value[name], maxLength: 120, onValue: (next: string) => onChange({ ...value, [name]: next }) });
  return (
    <details className="more-choices" open={["bring", "landmark", "access"].includes(error?.field ?? "") || undefined}>
      <summary>Help someone new decide</summary>
      <div className="stack">
        <p className="hint">All optional. Whatever you leave out shows as “not said yet”.</p>
        <div className="field-row">
          {levels ? <SelectField label={levels.label} value={levels.options[value.level] ? value.level : ""} options={levels.options} empty="Not said yet" onChange={(level) => onChange({ ...value, level })} /> : null}
          {interest === "food" ? <SelectField label="Cuisine" value={value.cuisine} options={CUISINES} empty="Not said yet" onChange={(cuisine) => onChange({ ...value, cuisine })} /> : null}
          <SelectField label="First-timers" value={value.firstTimers} options={FIRST_TIMERS} empty="Not said yet" onChange={(firstTimers) => onChange({ ...value, firstTimers })} />
        </div>
        <TextField label="What to bring" {...text("bring")} placeholder={interest === "badminton" ? "Non-marking shoes. I have two spare rackets…" : "Water and comfortable shoes…"} />
        <TextField label="How to find you" {...text("landmark")} placeholder="By the notice board, in a green cap…" hint="A public landmark, never a home address." />
        <TextField label="Getting in" {...text("access")} placeholder="Ground floor, one small step…" hint="Steps, lifts, washrooms, noise." />
      </div>
    </details>
  );
}

function DetailsPreview({ draft: { interest, details = {} } }: { draft: PlanDraft }) {
  const facts = [
    levelText(interest, details), details.cuisine ? CUISINES[details.cuisine] : "", details.firstTimers === undefined ? "" : details.firstTimers ? FIRST_TIMERS.yes : FIRST_TIMERS.no,
    details.bring ? `Bring: ${details.bring}` : "", details.landmark ? `Look for: ${details.landmark}` : "", details.access ? `Getting in: ${details.access}` : "",
  ].filter(Boolean);
  return facts.length ? <ul>{facts.map((fact) => <li key={fact}>{fact}</li>)}</ul> : <p className="muted">You haven’t added anything for first-timers. People will see “not said yet”.</p>;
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
            <Scene name={INTEREST_SCENES[interest]} sizes="6rem" />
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
      <Link className="text-link" href="/ask?help=start">Help me choose what to start</Link>
    </section>
  );
}
