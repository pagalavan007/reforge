"use client";

import { useId, useState, type ChangeEventHandler, type ReactNode, type Ref } from "react";

type FieldProps = {
  label: string;
  name: string;
  value: string;
  error?: string;
  hint?: string;
  readOnly?: boolean;
  type?: "text" | "email" | "password";
  autoComplete?: string;
  autoCapitalize?: "none" | "words";
  placeholder?: string;
  inputMode?: "email" | "text";
  onChange: ChangeEventHandler<HTMLInputElement>;
  onBlur: () => void;
  inputRef: Ref<HTMLInputElement>;
  trailing?: ReactNode;
};

/**
 * Open, underline-only field. The message region is always mounted and polite-live, so an
 * error that appears (or clears) is announced without moving focus.
 */
export function Field({
  label,
  name,
  value,
  error,
  hint,
  readOnly,
  type = "text",
  autoComplete,
  autoCapitalize,
  placeholder,
  inputMode,
  onChange,
  onBlur,
  inputRef,
  trailing,
}: FieldProps) {
  const id = useId();
  const messageId = `${id}-msg`;
  const hasMessage = Boolean(error || hint);

  return (
    <div className={`rf-field${error ? " has-error" : ""}`}>
      <label className="rf-field__label" htmlFor={id}>
        {label}
      </label>

      <div className="rf-field__control">
        <input
          ref={inputRef}
          id={id}
          name={name}
          type={type}
          value={value}
          readOnly={readOnly}
          onChange={onChange}
          onBlur={onBlur}
          className="rf-field__input"
          autoComplete={autoComplete}
          autoCapitalize={autoCapitalize}
          inputMode={inputMode}
          placeholder={placeholder}
          spellCheck={false}
          required
          aria-invalid={error ? true : undefined}
          aria-describedby={hasMessage ? messageId : undefined}
        />
        {trailing}
      </div>

      <div id={messageId} className="rf-field__msg" aria-live="polite">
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
    </div>
  );
}

type PasswordFieldProps = Omit<FieldProps, "type" | "trailing" | "inputMode" | "autoCapitalize">;

/** Password field with its own show/hide control (a text button, 44px tall hit area). */
export function PasswordField(props: PasswordFieldProps) {
  const [visible, setVisible] = useState(false);

  return (
    <Field
      {...props}
      type={visible ? "text" : "password"}
      trailing={
        <button
          type="button"
          className="rf-field__toggle"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? `Hide ${props.label.toLowerCase()}` : `Show ${props.label.toLowerCase()}`}
        >
          {visible ? "Hide" : "Show"}
        </button>
      }
    />
  );
}
