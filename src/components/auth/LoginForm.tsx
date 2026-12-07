"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Field, PasswordField } from "./Field";
import { SubmitButton } from "./SubmitButton";
import { useAuthForm, type Errors } from "./useAuthForm";
import { validateEmail, validateLoginPassword } from "./validation";
import { signInWithEmail } from "./auth-client";
import { AUTH_ROUTES } from "./auth-routes";
import { postLoginDestination } from "@/app/login/actions";

const ORDER = ["email", "password"] as const;
type Key = (typeof ORDER)[number];

function validate(values: Record<Key, string>): Errors<Key> {
  return {
    email: validateEmail(values.email),
    password: validateLoginPassword(values.password),
  };
}

export function LoginForm() {
  const router = useRouter();
  const [remember, setRemember] = useState(false);
  const [notice, setNotice] = useState<{ text: string; tone: "info" | "error" } | null>(null);
  const { field, handleSubmit, busy } = useAuthForm({ initial: { email: "", password: "" }, order: ORDER, validate });

  const onSubmit = handleSubmit(async (values) => {
    setNotice(null);
    const result = await signInWithEmail({ email: values.email.trim(), password: values.password, remember });
    if (result.ok) {
      router.push(await postLoginDestination());
      router.refresh();
      return;
    }
    setNotice({ text: result.message, tone: "error" });
  });

  return (
    <form className="rf-form" onSubmit={onSubmit} noValidate aria-label="Sign in">
      <Field
        {...field("email")}
        label="Email address"
        type="email"
        inputMode="email"
        autoComplete="username"
        autoCapitalize="none"
        placeholder="you@example.com"
      />
      <PasswordField {...field("password")} label="Password" autoComplete="current-password" />

      <div className="rf-form__row rf-form__row--split">
        <label className="rf-check">
          <input
            type="checkbox"
            checked={remember}
            onChange={(e) => setRemember(e.target.checked)}
            aria-describedby="rf-remember-note"
          />
          <span className="rf-check__box" aria-hidden="true">
            <svg viewBox="0 0 16 16" width="12" height="12" fill="none">
              <path d="m3.5 8.5 3 3 6-7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </span>
          <span>Remember me</span>
        </label>
        <Link href={AUTH_ROUTES.forgotPassword} className="rf-auth__link">
          Forgot password?
        </Link>
      </div>
      <p id="rf-remember-note" className="rf-form__note">
        Stay signed in on this device for 30 days. Leave it unchecked on a shared computer.
      </p>

      <div className="rf-form__submit">
        <SubmitButton label="Sign in" busyLabel="Signing in…" busy={busy} />
        <div role="status" className="rf-auth__status">
          {notice && <p className={`rf-auth__notice rf-auth__notice--${notice.tone}`}>{notice.text}</p>}
        </div>
      </div>

      <p className="rf-auth__switch">
        New to ReachForge?{" "}
        <Link href={AUTH_ROUTES.signup} className="rf-auth__link">
          Create an account
        </Link>
      </p>
    </form>
  );
}
