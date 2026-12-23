"use client";

import { useId } from "react";

type SelectProps<T extends string> = {
  label: string;
  value: T | "";
  options: Record<T, string>;
  onChange: (value: T | "") => void;
  /** Label for the empty choice. Leave out to require a choice. */
  empty?: string;
  hint?: string;
};

export function SelectField<T extends string>({ label, value, options, onChange, empty, hint }: SelectProps<T>) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <select
        id={id}
        value={value}
        aria-describedby={hint ? `${id}-hint` : undefined}
        onChange={(event) => onChange(event.target.value as T | "")}
      >
        {empty ? <option value="">{empty}</option> : null}
        {(Object.entries(options) as Array<[T, string]>).map(([key, text]) => (
          <option key={key} value={key}>{text}</option>
        ))}
      </select>
      {hint ? <p id={`${id}-hint`} className="hint">{hint}</p> : null}
    </div>
  );
}

type TextProps = Omit<React.InputHTMLAttributes<HTMLInputElement>, "onChange" | "id"> & {
  label: string;
  path: string;
  error?: { field?: string; message: string } | null;
  hint?: string;
  onValue: (value: string) => void;
};

export function TextField({ label, path, error, hint, onValue, ...input }: TextProps) {
  const wrong = error?.field === path;
  const described = [hint ? `${path}-hint` : "", wrong ? `${path}-error` : ""].filter(Boolean).join(" ");
  return (
    <div className="field">
      <label htmlFor={path}>{label}</label>
      <input
        autoComplete="off"
        {...input}
        id={path}
        name={path}
        aria-invalid={wrong}
        aria-describedby={described || undefined}
        onChange={(event) => onValue(event.target.value)}
      />
      {hint ? <p id={`${path}-hint`} className="hint">{hint}</p> : null}
      {wrong ? <p id={`${path}-error`} className="field-error">{error.message}</p> : null}
    </div>
  );
}

type WordsProps = { label: string; value: string; max: number; onValue: (value: string) => void; hint?: string; rows?: number };

export function WordsField({ label, value, max, onValue, hint, rows = 4 }: WordsProps) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <textarea id={id} value={value} maxLength={max} rows={rows} aria-describedby={hint ? `${id}-hint` : undefined} onChange={(event) => onValue(event.target.value)} />
      {hint ? <p id={`${id}-hint`} className="hint">{hint}</p> : null}
    </div>
  );
}

type ChecksProps<T extends string> = { label: string; options: Record<T, string>; value: T[]; onChange: (value: T[]) => void };

export function CheckGroup<T extends string>({ label, options, value, onChange }: ChecksProps<T>) {
  return (
    <fieldset>
      <legend className="legend">{label}</legend>
      <div className="choices">
        {(Object.entries(options) as Array<[T, string]>).map(([key, text]) => (
          <CheckField key={key} checked={value.includes(key)} onChange={(on) => onChange(on ? [...value, key] : value.filter((each) => each !== key))}>{text}</CheckField>
        ))}
      </div>
    </fieldset>
  );
}

export function CheckField({ checked, onChange, children }: { checked: boolean; onChange: (checked: boolean) => void; children: React.ReactNode }) {
  return (
    <label className="check">
      <input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} />
      <span>{children}</span>
    </label>
  );
}
