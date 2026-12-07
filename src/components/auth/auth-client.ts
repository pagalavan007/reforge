import { createClient } from "@/lib/supabase/client";
import { readRememberChoice, writeRememberChoice } from "@/lib/supabase/cookies-browser";
import { AUTH_ROUTES } from "./auth-routes";

/**
 * Auth boundary, backed by Supabase Auth (email + password).
 * The forms only know about these two functions and the AuthResult they return.
 */

export type AuthFailureReason =
  | "invalid_credentials"
  | "email_not_confirmed"
  | "rate_limited"
  | "network"
  | "unknown";

export type AuthResult =
  | { ok: true; next: "signed_in" | "check_email"; message: string }
  | { ok: false; reason: AuthFailureReason; message: string };

export type SignInInput = { email: string; password: string; remember: boolean };
export type SignUpInput = { fullName: string; email: string; password: string };

const NETWORK_MESSAGE = "We couldn’t reach the server. Check your connection and try again.";
const UNKNOWN_MESSAGE = "Something went wrong. Please try again.";

function failure(error: { code?: string; status?: number } | null): AuthResult {
  const code = error?.code ?? "";
  if (code === "invalid_credentials")
    return { ok: false, reason: "invalid_credentials", message: "That email and password don’t match." };
  if (code === "email_not_confirmed")
    return { ok: false, reason: "email_not_confirmed", message: "Confirm your email first. Check your inbox for the link." };
  if (code.includes("rate_limit") || error?.status === 429)
    return { ok: false, reason: "rate_limited", message: "Too many attempts. Please wait a minute and try again." };
  if (error?.status === 0)
    return { ok: false, reason: "network", message: NETWORK_MESSAGE };
  return { ok: false, reason: "unknown", message: UNKNOWN_MESSAGE };
}

export async function signInWithEmail({ email, password, remember }: SignInInput): Promise<AuthResult> {
  // The choice must be stored BEFORE signing in: the session cookies are written during the
  // call and take their lifetime (persistent or browser-session) from it.
  const previous = readRememberChoice();
  writeRememberChoice(remember);
  try {
    const { error } = await createClient().auth.signInWithPassword({ email, password });
    if (error) {
      writeRememberChoice(previous); // a failed attempt must not change an existing session's lifetime
      return failure(error);
    }
    return { ok: true, next: "signed_in", message: "You’re signed in." };
  } catch {
    writeRememberChoice(previous);
    return { ok: false, reason: "network", message: NETWORK_MESSAGE };
  }
}

export async function signUpWithEmail({ fullName, email, password }: SignUpInput): Promise<AuthResult> {
  try {
    const { data, error } = await createClient().auth.signUp({
      email,
      password,
      options: {
        data: { full_name: fullName },
        emailRedirectTo: `${window.location.origin}${AUTH_ROUTES.confirm}`,
      },
    });
    if (error) return failure(error);

    // Email confirmation off: Supabase returns a session straight away.
    if (data.session) return { ok: true, next: "signed_in", message: "Your account is ready." };

    // Email confirmation on. An already-registered email also lands here (no error is returned,
    // on purpose, so account existence isn't leaked), so the message is the same either way.
    return {
      ok: true,
      next: "check_email",
      message: "Check your inbox. We’ve sent a link to confirm your email before you sign in.",
    };
  } catch {
    return { ok: false, reason: "network", message: NETWORK_MESSAGE };
  }
}

/* ---------- password recovery ---------- */

export type PlainResult = { ok: true; message: string } | { ok: false; message: string };

export const RESET_REQUEST_MESSAGE =
  "If an account exists for that email, a reset link is on its way. It can take a minute to arrive, so check your spam folder too.";

/**
 * Asks Supabase to email a recovery link. The answer is deliberately the same whether or not the
 * address has an account. Rate limits are folded into that same answer too: Supabase only
 * rate-limits addresses that have an account, so surfacing it would reveal that one exists.
 * Only genuine network or server trouble is shown as an error.
 */
export async function requestPasswordReset(email: string): Promise<PlainResult> {
  try {
    const { error } = await createClient().auth.resetPasswordForEmail(email, {
      // Must be allowed under Authentication > URL Configuration > Redirect URLs.
      redirectTo: `${window.location.origin}${AUTH_ROUTES.confirm}?next=${AUTH_ROUTES.resetPassword}`,
    });
    if (!error) return { ok: true, message: RESET_REQUEST_MESSAGE };

    const status = error.status ?? 0;
    const code = error.code ?? "";
    if (status === 429 || code.includes("rate_limit")) return { ok: true, message: RESET_REQUEST_MESSAGE };
    if (status === 0) return { ok: false, message: NETWORK_MESSAGE };
    if (status >= 500) return { ok: false, message: "We couldn’t send the email just now. Please try again in a moment." };
    return { ok: true, message: RESET_REQUEST_MESSAGE };
  } catch {
    return { ok: false, message: NETWORK_MESSAGE };
  }
}

export type RecoveryCheck = "valid" | "invalid" | "error";

/** Asks the server whether this browser holds a valid, freshly verified recovery session. */
export async function checkRecoverySession(): Promise<RecoveryCheck> {
  try {
    const res = await fetch(AUTH_ROUTES.recoverySession, { cache: "no-store", credentials: "same-origin" });
    if (!res.ok) return "error";
    const body = (await res.json()) as { valid?: boolean };
    return body.valid ? "valid" : "invalid";
  } catch {
    return "error";
  }
}

export type PasswordUpdateResult =
  | { ok: true }
  | { ok: false; reason: "invalid_link" | "same_password" | "weak_password" | "network" | "unknown"; message: string };

export async function updatePasswordWithRecovery(password: string): Promise<PasswordUpdateResult> {
  try {
    const res = await fetch(AUTH_ROUTES.recoverySession, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      cache: "no-store",
      body: JSON.stringify({ password }),
    });
    const body = (await res.json().catch(() => ({}))) as { ok?: boolean; reason?: string };
    if (res.ok && body.ok) return { ok: true };
    switch (body.reason) {
      case "invalid_link":
        return { ok: false, reason: "invalid_link", message: "This reset link is no longer valid." };
      case "same_password":
        return { ok: false, reason: "same_password", message: "Choose a password you haven’t used before." };
      case "weak_password":
        return { ok: false, reason: "weak_password", message: "That password is too easy to guess. Try a longer or less common one." };
      case "rate_limited":
        return { ok: false, reason: "unknown", message: "Too many attempts. Please wait a minute and try again." };
      default:
        return { ok: false, reason: "unknown", message: UNKNOWN_MESSAGE };
    }
  } catch {
    return { ok: false, reason: "network", message: NETWORK_MESSAGE };
  }
}
