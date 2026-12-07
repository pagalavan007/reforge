import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { AUTH_ROUTES } from "@/components/auth/auth-routes";
import {
  CONFIRMATION_STATUS,
  CONFIRMATION_STATUS_PARAM,
  RECOVERY_STATUS,
  type ConfirmationStatus,
  type RecoveryStatus,
} from "@/components/auth/confirmation-status";
import { createClient } from "@/lib/supabase/server";
import { RECOVERY_COOKIE, RECOVERY_WINDOW_SECONDS } from "@/lib/supabase/recovery";

/**
 * Was the link itself bad (malformed, used, expired)? Supabase reports those as `otp_expired`
 * or another 4xx. Rate limits (429), server errors and network failures are not the link's
 * fault, so they get a different, "try again" message.
 */
function isBadLink(error: { code?: string; status?: number }): boolean {
  if (error.code === "otp_expired") return true;
  const { status } = error;
  return typeof status === "number" && status >= 400 && status < 500 && status !== 429;
}

function loginRedirect(request: NextRequest, status: ConfirmationStatus) {
  const url = new URL(AUTH_ROUTES.login, request.url);
  url.searchParams.set(CONFIRMATION_STATUS_PARAM, status);
  return NextResponse.redirect(url);
}

function recoveryRedirect(request: NextRequest, status: RecoveryStatus) {
  const url = new URL(AUTH_ROUTES.resetPassword, request.url);
  url.searchParams.set(CONFIRMATION_STATUS_PARAM, status);
  return NextResponse.redirect(url);
}

/**
 * Email-link landing: exchanges the token for a session cookie, then redirects.
 * Serves signup confirmation and password recovery. A recovery link that fails goes to
 * /reset-password (which explains and offers a fresh link); everything else goes to /login.
 */
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const tokenHash = searchParams.get("token_hash");
  const code = searchParams.get("code");
  const type = searchParams.get("type") as EmailOtpType | null;

  // Only allow same-site relative redirects.
  // A confirmed signup link with no explicit destination starts onboarding; anything else goes home.
  const rawNext = searchParams.get("next") ?? (type === "signup" ? AUTH_ROUTES.afterSignup : "/");
  // URL treats backslashes as path separators; reject them so a same-site-looking value cannot
  // normalize into an external origin after the prefix check.
  const next = rawNext.startsWith("/") && !rawNext.startsWith("//") && !rawNext.includes("\\") ? rawNext : "/";

  // A recovery link is recognised by its type, or by the page it is headed for. The second case
  // covers Supabase bouncing an expired link back here with no token at all.
  const isRecovery = type === "recovery" || next === AUTH_ROUTES.resetPassword;
  const fail = (bad: boolean) =>
    isRecovery
      ? recoveryRedirect(request, bad ? RECOVERY_STATUS.invalidLink : RECOVERY_STATUS.failed)
      : loginRedirect(request, bad ? CONFIRMATION_STATUS.invalidLink : CONFIRMATION_STATUS.failed);

  // Supabase can also bounce an expired link back here with error parameters instead of a token.
  const reportedError = searchParams.has("error") || searchParams.has("error_code");
  if (reportedError || (!tokenHash && !code) || (tokenHash && !type)) return fail(true);

  const supabase = await createClient();
  try {
    // `token_hash` is what the ReachForge email templates send. `code` is the PKCE fallback if a
    // template still uses Supabase's default {{ .ConfirmationURL }}; it only works in the browser
    // that asked for the email.
    const { data, error } = tokenHash
      ? await supabase.auth.verifyOtp({ type: type as EmailOtpType, token_hash: tokenHash })
      : await supabase.auth.exchangeCodeForSession(code as string);
    if (error) return fail(isBadLink(error));

    const response = NextResponse.redirect(new URL(isRecovery ? AUTH_ROUTES.resetPassword : next, request.url));
    if (isRecovery) {
      // Marks this browser as having just proved control of the mailbox. /reset-password refuses to
      // change a password without it, so an ordinary signed-in session can't be used for that.
      // httpOnly, bound to the user, and valid for a short window only.
      const userId = data.user?.id;
      if (!userId) return fail(false);
      response.cookies.set(RECOVERY_COOKIE, userId, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: "/",
        maxAge: RECOVERY_WINDOW_SECONDS,
      });
    }
    return response;
  } catch {
    return fail(false);
  }
}
