"use client";

import { useMemo, useRef, useState, type ChangeEvent, type FormEvent } from "react";

export type Errors<K extends string> = Partial<Record<K, string>>;

type Options<K extends string> = {
  initial: Record<K, string>;
  /** Field order = focus order for the first invalid field. Pass a module-level constant. */
  order: readonly K[];
  /** Pure validator. Pass a module-level function. */
  validate: (values: Record<K, string>) => Errors<K>;
};

/**
 * Small form controller: values, touched/submitted-gated errors (so nothing is flagged
 * before the person has had a chance to type), focus-first-invalid, and a busy flag.
 * Errors are derived from current values, so they clear the moment a field becomes valid
 * and the confirm-password mismatch tracks the password field live.
 */
export function useAuthForm<K extends string>({ initial, order, validate }: Options<K>) {
  const [values, setValues] = useState(initial);
  const [touched, setTouched] = useState<Partial<Record<K, boolean>>>({});
  const [submitted, setSubmitted] = useState(false);
  const [busy, setBusy] = useState(false);
  const refs = useRef<Partial<Record<K, HTMLInputElement | null>>>({});

  const problems = useMemo(() => validate(values), [validate, values]);

  const errors = useMemo(() => {
    const visible: Errors<K> = {};
    for (const key of order) {
      if ((submitted || touched[key]) && problems[key]) visible[key] = problems[key];
    }
    return visible;
  }, [order, problems, submitted, touched]);

  const field = (key: K) => ({
    name: key,
    value: values[key],
    error: errors[key],
    readOnly: busy,
    onChange: (e: ChangeEvent<HTMLInputElement>) => {
      const next = e.target.value;
      setValues((prev) => ({ ...prev, [key]: next }));
    },
    onBlur: () => setTouched((prev) => (prev[key] ? prev : { ...prev, [key]: true })),
    inputRef: (el: HTMLInputElement | null) => {
      refs.current[key] = el;
    },
  });

  const handleSubmit =
    (onValid: (values: Record<K, string>) => Promise<void>) => async (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      if (busy) return;
      setSubmitted(true);

      const firstInvalid = order.find((key) => problems[key]);
      if (firstInvalid) {
        refs.current[firstInvalid]?.focus();
        return;
      }

      setBusy(true);
      try {
        await onValid(values);
      } finally {
        setBusy(false);
      }
    };

  return { field, handleSubmit, busy };
}
