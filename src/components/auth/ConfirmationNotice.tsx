"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AUTH_ROUTES } from "./auth-routes";
import { CONFIRMATION_MESSAGES, CONFIRMATION_STATUS_PARAM, isConfirmationStatus } from "./confirmation-status";

/**
 * Explains why an email-confirmation link didn't work, using the `?status=` code that
 * /auth/confirm adds to /login. Wrap in <Suspense> so the login page stays prerendered.
 */
export function ConfirmationNotice() {
  const status = useSearchParams().get(CONFIRMATION_STATUS_PARAM);
  if (!isConfirmationStatus(status)) return null;

  return (
    <div role="alert" className="rf-auth__notice rf-auth__notice--error rf-auth__notice--banner">
      <p>{CONFIRMATION_MESSAGES[status]}</p>
      <Link href={AUTH_ROUTES.signup} className="rf-auth__link">
        Back to sign up
      </Link>
    </div>
  );
}
