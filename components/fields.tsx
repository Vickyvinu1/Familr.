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
