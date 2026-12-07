"use client";

import { useId, useState, type KeyboardEvent, type ReactNode } from "react";
import { addTag } from "./validation";

/* Form controls for onboarding. They reuse the auth field styles (.rf-field*) so inputs look and
   behave exactly like /login and /signup: open underline, emerald focus line, vermilion errors. */

function Message({ id, error, hint }: { id: string; error?: string; hint?: string }) {
  return (
    <div id={id} className="rf-field__msg" aria-live="polite">
      {error ? (
        <p className="rf-field__error">
          <svg viewBox="0 0 16 16" width="14" height="14" fill="none" aria-hidden="true">
            <circle cx="8" cy="8" r="6.6" stroke="currentColor" strokeWidth="1.3" />
            <path d="M8 4.6v4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
            <circle cx="8" cy="11.1" r=".9" fill="currentColor" />
          </svg>
          <span>{error}</span>
        </p>
      ) : hint ? (
        <p className="rf-field__hint">{hint}</p>
      ) : null}
    </div>
  );
}

function Label({ id, htmlFor, text, optional }: { id?: string; htmlFor?: string; text: string; optional?: boolean }) {
  return (
    <label id={id} className="rf-field__label" htmlFor={htmlFor}>
      {text}
      {optional && <span className="rf-ob__optional">Optional</span>}
    </label>
  );
}

/* --------------------------------------------------------------- section */

/* Lower-case roman numerals mark sections inside a step, so they never read as step numbers. */
const ROMAN = ["i", "ii", "iii", "iv", "v", "vi"] as const;

/** A numbered, titled block of related fields. Purely structural: it adds no state and no validation. */
export function FormSection({
  index,
  title,
  blurb,
  children,
}: {
  index: number;
  title: string;
  blurb?: string;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <section className="rf-ob__section" aria-labelledby={id}>
      <header className="rf-ob__section-head">
        <span className="rf-ob__section-no" aria-hidden="true">
          {ROMAN[index - 1] ?? String(index)}
        </span>
        <div>
          <h3 id={id} className="rf-ob__section-title">
            {title}
          </h3>
          {blurb && <p className="rf-ob__section-blurb">{blurb}</p>}
        </div>
      </header>
      {children}
    </section>
  );
}

/* ------------------------------------------------------------------ text */

type TextFieldProps = {
  label: string;
  name: string;
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  error?: string;
  hint?: string;
  optional?: boolean;
  placeholder?: string;
  autoComplete?: string;
  inputMode?: "text" | "url" | "numeric" | "email" | "tel";
  autoCapitalize?: "none" | "words";
  suggestions?: readonly string[];
};

export function TextField({
  label, name, value, onChange, onBlur, error, hint, optional, placeholder, autoComplete, inputMode, autoCapitalize, suggestions,
}: TextFieldProps) {
  const id = useId();
  const msg = `${id}-msg`;
  const list = `${id}-list`;
  return (
    <div className={`rf-field${error ? " has-error" : ""}`} data-field={name}>
      <Label htmlFor={id} text={label} optional={optional} />
      <div className="rf-field__control">
        <input
          id={id}
          name={name}
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onBlur={onBlur}
          className="rf-field__input"
          placeholder={placeholder}
          autoComplete={autoComplete}
          autoCapitalize={autoCapitalize}
          inputMode={inputMode}
          spellCheck={false}
          list={suggestions ? list : undefined}
          required={!optional}
          aria-invalid={error ? true : undefined}
          aria-describedby={error || hint ? msg : undefined}
        />
      </div>
      {suggestions && (
        <datalist id={list}>
          {suggestions.map((s) => (
            <option key={s} value={s} />
          ))}
        </datalist>
      )}
      <Message id={msg} error={error} hint={hint} />
    </div>
  );
}

type TextAreaFieldProps = {
  label: string;
  name: string;
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  error?: string;
  hint?: string;
  optional?: boolean;
  placeholder?: string;
  max: number;
  rows?: number;
};

export function TextAreaField({ label, name, value, onChange, onBlur, error, hint, optional, placeholder, max, rows = 4 }: TextAreaFieldProps) {
  const id = useId();
  const msg = `${id}-msg`;
  const over = value.length > max;
  return (
    <div className={`rf-field${error ? " has-error" : ""}`} data-field={name}>
      <Label htmlFor={id} text={label} optional={optional} />
      <div className="rf-field__control">
        <textarea
          id={id}
          name={name}
          value={value}
          rows={rows}
          onChange={(e) => onChange(e.target.value)}
          onBlur={onBlur}
          className="rf-field__input rf-ob__textarea"
          placeholder={placeholder}
          required={!optional}
          aria-invalid={error ? true : undefined}
          aria-describedby={error || hint ? msg : undefined}
        />
      </div>
      <div className="rf-ob__meta">
        <Message id={msg} error={error} hint={hint} />
        <span className={`rf-ob__counter${over ? " is-over" : ""}`} aria-hidden="true">
          {value.length}/{max}
        </span>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------- select */

type SelectFieldProps = {
  label: string;
  name: string;
  value: string;
  options: readonly string[];
  placeholder: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  error?: string;
  hint?: string;
};

export function SelectField({ label, name, value, options, placeholder, onChange, onBlur, error, hint }: SelectFieldProps) {
  const id = useId();
  const msg = `${id}-msg`;
  return (
    <div className={`rf-field${error ? " has-error" : ""}`} data-field={name}>
      <Label htmlFor={id} text={label} />
      <div className="rf-field__control">
        <select
          id={id}
          name={name}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onBlur={onBlur}
          className="rf-field__input rf-ob__select"
          required
          aria-invalid={error ? true : undefined}
          aria-describedby={error || hint ? msg : undefined}
        >
          <option value="">{placeholder}</option>
          {options.map((o) => (
            <option key={o} value={o}>
              {o}
            </option>
          ))}
        </select>
        <svg className="rf-ob__chevron" viewBox="0 0 16 16" width="14" height="14" fill="none" aria-hidden="true">
          <path d="m3.5 6 4.5 4.5L12.5 6" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </div>
      <Message id={msg} error={error} hint={hint} />
    </div>
  );
}

/* ----------------------------------------------------------------- chips */

type ChipGroupProps = {
  label: string;
  name: string;
  options: readonly string[];
  values: string[];
  onChange: (values: string[]) => void;
  onTouch?: () => void;
  error?: string;
  hint?: string;
  /** Picking this option clears the others, and picking any other option clears this one. */
  exclusive?: string;
};

export function ChipGroup({ label, name, options, values, onChange, onTouch, error, hint, exclusive }: ChipGroupProps) {
  const id = useId();
  const msg = `${id}-msg`;

  const toggle = (option: string) => {
    let next: string[];
    if (values.includes(option)) next = values.filter((v) => v !== option);
    else if (exclusive && option === exclusive) next = [option];
    else next = [...values.filter((v) => v !== exclusive), option];
    onChange(next);
    onTouch?.();
  };

  return (
    <div className={`rf-field${error ? " has-error" : ""}`} data-field={name}>
      <div className="rf-ob__label-row">
        <span id={`${id}-label`} className="rf-field__label">
          {label}
        </span>
        {values.length > 0 && <span className="rf-ob__count-pill">{values.length} selected</span>}
      </div>
      <div
        className="rf-ob__chips"
        role="group"
        aria-labelledby={`${id}-label`}
        aria-describedby={error || hint ? msg : undefined}
      >
        {options.map((option) => {
          const on = values.includes(option);
          return (
            <button key={option} type="button" className="rf-ob__chip" aria-pressed={on} onClick={() => toggle(option)}>
              <svg className="rf-ob__chip-check" viewBox="0 0 16 16" width="12" height="12" fill="none" aria-hidden="true">
                <path d="m3.5 8.5 3 3 6-7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              {option}
            </button>
          );
        })}
      </div>
      <Message id={msg} error={error} hint={hint} />
    </div>
  );
}

/* ------------------------------------------------------------------ tags */

type TagFieldProps = {
  label: string;
  name: string;
  values: string[];
  onChange: (values: string[]) => void;
  onTouch?: () => void;
  max: number;
  maxLength?: number;
  placeholder: string;
  suggestions: readonly string[];
  error?: string;
  hint?: string;
};

/** Type and press Enter (or comma, or Add) to turn text into removable tags. Nothing typed is thrown away on error. */
export function TagField({ label, name, values, onChange, onTouch, max, maxLength, placeholder, suggestions, error, hint }: TagFieldProps) {
  const id = useId();
  const msg = `${id}-msg`;
  const [draft, setDraft] = useState("");
  const [localError, setLocalError] = useState<string | undefined>();

  /** Commits the draft (it may hold several comma-separated items). Returns true if nothing was refused. */
  const commit = (): boolean => {
    const parts = draft.split(/[,\n]/).map((p) => p.trim()).filter(Boolean);
    if (parts.length === 0) {
      setLocalError(undefined);
      return true;
    }
    let list = values;
    let refused: string | undefined;
    const leftover: string[] = [];
    for (const part of parts) {
      const result = addTag(list, part, max, maxLength);
      if (result.error) {
        refused ??= result.error;
        leftover.push(part);
      } else {
        list = result.list;
      }
    }
    if (list !== values) onChange(list);
    setDraft(leftover.join(", "));
    setLocalError(refused);
    onTouch?.();
    return !refused;
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault(); // Enter here adds a tag; it must not submit the step
      commit();
    }
  };

  const remove = (tag: string) => {
    onChange(values.filter((v) => v !== tag));
    setLocalError(undefined);
    onTouch?.();
  };

  const addSuggestion = (tag: string) => {
    const result = addTag(values, tag, max, maxLength);
    if (result.error) setLocalError(result.error);
    else {
      onChange(result.list);
      setLocalError(undefined);
    }
    onTouch?.();
  };

  const shownError = error ?? localError;
  const open = suggestions.filter((s) => !values.some((v) => v.toLowerCase() === s.toLowerCase())).slice(0, 8);

  return (
    <div className={`rf-field${shownError ? " has-error" : ""}`} data-field={name}>
      <Label htmlFor={id} text={label} />
      <div className="rf-field__control">
        <input
          id={id}
          name={name}
          type="text"
          value={draft}
          onChange={(e) => {
            setDraft(e.target.value);
            if (localError) setLocalError(undefined);
          }}
          onKeyDown={onKeyDown}
          onBlur={() => {
            if (draft.trim()) commit();
            else onTouch?.();
          }}
          className="rf-field__input"
          placeholder={placeholder}
          autoComplete="off"
          spellCheck={false}
          enterKeyHint="enter"
          aria-invalid={shownError ? true : undefined}
          aria-describedby={shownError || hint ? msg : undefined}
        />
        <button type="button" className="rf-field__toggle rf-ob__add" onClick={commit} aria-label={`Add to ${label.toLowerCase()}`}>
          Add
        </button>
      </div>

      {values.length > 0 && (
        <ul className="rf-ob__tags" aria-label={`Selected: ${label.toLowerCase()}`}>
          {values.map((tag) => (
            <li key={tag} className="rf-ob__tag">
              <span>{tag}</span>
              <button type="button" onClick={() => remove(tag)} aria-label={`Remove ${tag}`}>
                <svg viewBox="0 0 16 16" width="12" height="12" fill="none" aria-hidden="true">
                  <path d="m4 4 8 8M12 4l-8 8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                </svg>
              </button>
            </li>
          ))}
        </ul>
      )}

      {open.length > 0 && (
        <div className="rf-ob__suggest" role="group" aria-label={`Suggestions for ${label.toLowerCase()}`}>
          {open.map((s) => (
            <button key={s} type="button" className="rf-ob__chip rf-ob__chip--ghost" onClick={() => addSuggestion(s)} aria-label={`Add ${s}`}>
              <span aria-hidden="true">+</span> {s}
            </button>
          ))}
        </div>
      )}

      <div className="rf-ob__meta">
        <Message id={msg} error={shownError} hint={hint} />
        <span className="rf-ob__counter" aria-hidden="true">
          {values.length}/{max}
        </span>
      </div>
    </div>
  );
}
