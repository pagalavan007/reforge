"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { PasswordField } from "./Field";
import { SubmitButton } from "./SubmitButton";
import { useAuthForm, type Errors } from "./useAuthForm";
import { PASSWORD_HINT, validateConfirmPassword, validateNewPassword } from "./validation";
import { checkRecoverySession, updatePasswordWithRecovery } from "./auth-client";
import { AUTH_ROUTES } from "./auth-routes";
import {
  CONFIRMATION_STATUS_PARAM,
  RECOVERY_MESSAGES,
  RECOVERY_STATUS,
  isRecoveryStatus,
  type RecoveryStatus,
} from "./confirmation-status";

const ORDER = ["password", "confirmPassword"] as const;
type Key = (typeof ORDER)[number];

function validate(values: Record<Key, string>): Errors<Key> {
  return {
    password: validateNewPassword(values.password),
    confirmPassword: validateConfirmPassword(values.confirmPassword, values.password),
  };
}

type Phase = "checking" | "ready" | "done" | { problem: RecoveryStatus };

/** Panel for a reset link that can't be used: says why and offers a fresh one. */
function LinkProblem({ status }: { status: RecoveryStatus }) {
  return (
    <div className="rf-auth__panel">
      <div role="alert" className="rf-auth__notice rf-auth__notice--error">
        <p>{RECOVERY_MESSAGES[status]}</p>
      </div>
      <Link href={AUTH_ROUTES.forgotPassword} className="rf-btn rf-btn--primary rf-btn--lg rf-auth__submit rf-auth__submit--link">
        <span className="rf-btn__label">Request a new link</span>
      </Link>
      <p className="rf-auth__switch">
        <Link href={AUTH_ROUTES.login} className="rf-auth__link">
          Back to sign in
        </Link>
      </p>
    </div>
  );
}

export function ResetPasswordForm() {
  const reported = useSearchParams().get(CONFIRMATION_STATUS_PARAM);
  const [phase, setPhase] = useState<Phase>(
    isRecoveryStatus(reported) ? { problem: reported } : "checking",
  );
  const [notice, setNotice] = useState<string | null>(null);
  const { field, handleSubmit, busy } = useAuthForm({
    initial: { password: "", confirmPassword: "" },
    order: ORDER,
    validate,
  });

  // Ask the server whether this browser really holds a recovery session before showing the form.
  useEffect(() => {
    if (phase !== "checking") return;
    let cancelled = false;
    checkRecoverySession().then((result) => {
      if (cancelled) return;
      if (result === "valid") setPhase("ready");
      else setPhase({ problem: result === "invalid" ? RECOVERY_STATUS.invalidLink : RECOVERY_STATUS.failed });
    });
    return () => {
      cancelled = true;
    };
  }, [phase]);

  const onSubmit = handleSubmit(async (values) => {
    setNotice(null);
    const result = await updatePasswordWithRecovery(values.password);
    if (result.ok) {
      setPhase("done");
      return;
    }
    if (result.reason === "invalid_link") {
      setPhase({ problem: RECOVERY_STATUS.invalidLink });
      return;
    }
    setNotice(result.message);
  });

  if (phase === "checking") {
    return (
      <div role="status" className="rf-auth__panel rf-auth__panel--wait">
        <svg className="rf-auth__spinner" viewBox="0 0 20 20" width="20" height="20" fill="none" aria-hidden="true">
          <circle cx="10" cy="10" r="7.5" stroke="currentColor" strokeOpacity=".28" strokeWidth="2" />
          <path d="M17.5 10A7.5 7.5 0 0 0 10 2.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>
        <p>Checking your reset link…</p>
      </div>
    );
  }

  if (phase === "done") {
    return (
      <div className="rf-auth__panel">
        <div role="status" className="rf-auth__notice rf-auth__notice--success">
          <p>Your password has been updated. For your security, you’ve been signed out everywhere. Sign in with your new password.</p>
        </div>
        <Link href={AUTH_ROUTES.login} className="rf-btn rf-btn--primary rf-btn--lg rf-auth__submit rf-auth__submit--link">
          <span className="rf-btn__label">Go to sign in</span>
        </Link>
      </div>
    );
  }

  if (typeof phase === "object") return <LinkProblem status={phase.problem} />;

  return (
    <form className="rf-form" onSubmit={onSubmit} noValidate aria-label="Choose a new password">
      <PasswordField {...field("password")} label="New password" autoComplete="new-password" hint={PASSWORD_HINT} />
      <PasswordField {...field("confirmPassword")} label="Confirm new password" autoComplete="new-password" />

      <div className="rf-form__submit">
        <SubmitButton label="Save new password" busyLabel="Saving…" busy={busy} />
        <div role="status" className="rf-auth__status">
          {notice && <p className="rf-auth__notice rf-auth__notice--error">{notice}</p>}
        </div>
      </div>
    </form>
  );
}
