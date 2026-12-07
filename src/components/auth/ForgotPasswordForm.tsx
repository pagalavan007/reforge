"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Field } from "./Field";
import { SubmitButton } from "./SubmitButton";
import { useAuthForm, type Errors } from "./useAuthForm";
import { validateEmail } from "./validation";
import { requestPasswordReset } from "./auth-client";
import { AUTH_ROUTES } from "./auth-routes";

const ORDER = ["email"] as const;
type Key = (typeof ORDER)[number];

/** Seconds before another link can be requested (matches Supabase's per-address email limit). */
const RESEND_SECONDS = 60;

function validate(values: Record<Key, string>): Errors<Key> {
  return { email: validateEmail(values.email) };
}

export function ForgotPasswordForm() {
  const [notice, setNotice] = useState<{ text: string; tone: "info" | "error" } | null>(null);
  const [cooldown, setCooldown] = useState(0);
  const { field, handleSubmit, busy } = useAuthForm({ initial: { email: "" }, order: ORDER, validate });

  // Counts the cooldown down once a second; the interval stops itself at zero.
  const cooling = cooldown > 0;
  useEffect(() => {
    if (!cooling) return;
    const timer = window.setInterval(() => setCooldown((s) => Math.max(0, s - 1)), 1000);
    return () => window.clearInterval(timer);
  }, [cooling]);

  const submit = handleSubmit(async (values) => {
    setNotice(null);
    const result = await requestPasswordReset(values.email.trim());
    setNotice({ text: result.message, tone: result.ok ? "info" : "error" });
    if (result.ok) setCooldown(RESEND_SECONDS);
  });

  return (
    <form
      className="rf-form"
      onSubmit={(e) => (cooldown > 0 ? e.preventDefault() : submit(e))}
      noValidate
      aria-label="Reset your password"
    >
      <Field
        {...field("email")}
        label="Email address"
        type="email"
        inputMode="email"
        autoComplete="email"
        autoCapitalize="none"
        placeholder="you@example.com"
      />

      <div className="rf-form__submit">
        <SubmitButton
          label={cooldown > 0 ? `Send again in ${cooldown}s` : "Send reset link"}
          busyLabel="Sending…"
          busy={busy}
          locked={cooldown > 0}
        />
        <div role="status" className="rf-auth__status">
          {notice && <p className={`rf-auth__notice rf-auth__notice--${notice.tone}`}>{notice.text}</p>}
        </div>
      </div>

      <p className="rf-auth__switch">
        Remembered it?{" "}
        <Link href={AUTH_ROUTES.login} className="rf-auth__link">
          Back to sign in
        </Link>
      </p>
    </form>
  );
}
