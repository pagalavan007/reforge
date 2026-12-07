"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Field, PasswordField } from "./Field";
import { SubmitButton } from "./SubmitButton";
import { useAuthForm, type Errors } from "./useAuthForm";
import {
  PASSWORD_HINT,
  validateConfirmPassword,
  validateEmail,
  validateFullName,
  validateNewPassword,
} from "./validation";
import { signUpWithEmail } from "./auth-client";
import { AUTH_ROUTES } from "./auth-routes";

const ORDER = ["fullName", "email", "password", "confirmPassword"] as const;
type Key = (typeof ORDER)[number];

function validate(values: Record<Key, string>): Errors<Key> {
  return {
    fullName: validateFullName(values.fullName),
    email: validateEmail(values.email),
    password: validateNewPassword(values.password),
    confirmPassword: validateConfirmPassword(values.confirmPassword, values.password),
  };
}

export function SignupForm() {
  const router = useRouter();
  const [notice, setNotice] = useState<{ text: string; tone: "info" | "error" } | null>(null);
  const { field, handleSubmit, busy } = useAuthForm({
    initial: { fullName: "", email: "", password: "", confirmPassword: "" },
    order: ORDER,
    validate,
  });

  const onSubmit = handleSubmit(async (values) => {
    setNotice(null);
    const result = await signUpWithEmail({
      fullName: values.fullName.trim(),
      email: values.email.trim(),
      password: values.password,
    });
    if (result.ok && result.next === "signed_in") {
      // A brand-new account starts with onboarding. (Returning users signing in go to afterAuth instead.)
      router.push(AUTH_ROUTES.afterSignup);
      router.refresh();
      return;
    }
    setNotice({ text: result.message, tone: result.ok ? "info" : "error" });
  });

  return (
    <form className="rf-form" onSubmit={onSubmit} noValidate aria-label="Create account">
      <Field
        {...field("fullName")}
        label="Full name"
        autoComplete="name"
        autoCapitalize="words"
        placeholder="Your full name"
      />
      <Field
        {...field("email")}
        label="Email address"
        type="email"
        inputMode="email"
        autoComplete="email"
        autoCapitalize="none"
        placeholder="you@example.com"
      />
      <PasswordField {...field("password")} label="Password" autoComplete="new-password" hint={PASSWORD_HINT} />
      <PasswordField {...field("confirmPassword")} label="Confirm password" autoComplete="new-password" />

      <div className="rf-form__submit">
        <SubmitButton label="Create account" busyLabel="Creating account…" busy={busy} />
        <div role="status" className="rf-auth__status">
          {notice && <p className={`rf-auth__notice rf-auth__notice--${notice.tone}`}>{notice.text}</p>}
        </div>
      </div>

      <p className="rf-auth__switch">
        Already have an account?{" "}
        <Link href={AUTH_ROUTES.login} className="rf-auth__link">
          Sign in
        </Link>
      </p>
    </form>
  );
}
