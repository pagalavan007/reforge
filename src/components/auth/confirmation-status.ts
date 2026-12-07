/**
 * Outcome codes passed from /auth/confirm to /login as `?status=<code>`.
 * Only these fixed codes are ever shown; anything else in the URL is ignored, and no error
 * text from Supabase is forwarded, so nothing sensitive can reach the page.
 */
export const CONFIRMATION_STATUS_PARAM = "status";

export const CONFIRMATION_STATUS = {
  /** The link is malformed, already used, or past its expiry. */
  invalidLink: "confirmation_link_invalid",
  /** The link couldn't be checked right now (rate limit, network or server trouble). */
  failed: "confirmation_failed",
} as const;

export type ConfirmationStatus = (typeof CONFIRMATION_STATUS)[keyof typeof CONFIRMATION_STATUS];

export const CONFIRMATION_MESSAGES: Record<ConfirmationStatus, string> = {
  [CONFIRMATION_STATUS.invalidLink]:
    "This confirmation link is invalid or has expired. Create your account again to get a fresh confirmation email, or sign in if you’ve already confirmed.",
  [CONFIRMATION_STATUS.failed]:
    "We couldn’t confirm your email just now. Please try the link again in a moment, or create your account again to get a fresh confirmation email.",
};

export function isConfirmationStatus(value: string | null): value is ConfirmationStatus {
  return value !== null && Object.values<string>(CONFIRMATION_STATUS).includes(value);
}

/**
 * Password-recovery equivalents, passed from /auth/confirm to /reset-password as `?status=<code>`.
 * Same rule as above: fixed codes only, no Supabase text forwarded.
 */
export const RECOVERY_STATUS = {
  invalidLink: "recovery_link_invalid",
  failed: "recovery_failed",
} as const;

export type RecoveryStatus = (typeof RECOVERY_STATUS)[keyof typeof RECOVERY_STATUS];

export function isRecoveryStatus(value: string | null): value is RecoveryStatus {
  return value !== null && Object.values<string>(RECOVERY_STATUS).includes(value);
}

export const RECOVERY_MESSAGES: Record<RecoveryStatus, string> = {
  [RECOVERY_STATUS.invalidLink]:
    "This password reset link is invalid or has expired. Reset links work once and only for a short time. Request a new one to continue.",
  [RECOVERY_STATUS.failed]:
    "We couldn’t check your reset link just now. Please try the link again in a moment, or request a new one.",
};
