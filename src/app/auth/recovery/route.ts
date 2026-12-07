import { NextResponse, type NextRequest } from "next/server";
import { PASSWORD_MAX_LENGTH, validateNewPassword } from "@/components/auth/validation";
import { createClient } from "@/lib/supabase/server";
import { RECOVERY_COOKIE } from "@/lib/supabase/recovery";

const NO_STORE = { "Cache-Control": "private, no-store" };

type Reason = "invalid_link" | "same_password" | "weak_password" | "rate_limited" | "unknown";

function json(body: Record<string, unknown>, status = 200) {
  return NextResponse.json(body, { status, headers: NO_STORE });
}

function failure(reason: Reason, status: number) {
  return json({ ok: false, reason }, status);
}

/**
 * A recovery session is valid only when BOTH hold:
 *  - the httpOnly recovery cookie is present (set by /auth/confirm after a recovery link verified), and
 *  - Supabase confirms a signed-in user, via getUser() (a server check, not just a cookie read),
 *    and that user is the one the cookie was issued for.
 */
async function getRecoveryContext(request: NextRequest) {
  const marker = request.cookies.get(RECOVERY_COOKIE)?.value;
  if (!marker) return null;
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user || data.user.id !== marker) return null;
  return { supabase };
}

/** GET: is there a valid recovery session right now? */
export async function GET(request: NextRequest) {
  try {
    return json({ valid: (await getRecoveryContext(request)) !== null });
  } catch {
    return json({ valid: false }, 503);
  }
}

/** POST { password }: saves the new password, then ends every session so the person signs in fresh. */
export async function POST(request: NextRequest) {
  // CSRF: JSON bodies can't be sent cross-site without CORS, and any Origin header must be ours.
  const origin = request.headers.get("origin");
  if (origin && origin !== request.nextUrl.origin) return failure("unknown", 403);
  if (!request.headers.get("content-type")?.includes("application/json")) return failure("unknown", 415);

  let password: unknown;
  try {
    ({ password } = (await request.json()) as { password?: unknown });
  } catch {
    return failure("unknown", 400);
  }
  if (typeof password !== "string" || password.length > PASSWORD_MAX_LENGTH + 1 || validateNewPassword(password)) {
    return failure("weak_password", 400);
  }

  try {
    const context = await getRecoveryContext(request);
    if (!context) return failure("invalid_link", 401);
    const { supabase } = context;

    const { error } = await supabase.auth.updateUser({ password });
    if (error) {
      const code = error.code ?? "";
      if (code === "same_password") return failure("same_password", 422);
      if (code === "weak_password") return failure("weak_password", 422);
      if (error.status === 429 || code.includes("rate_limit")) return failure("rate_limited", 429);
      if (error.status === 401 || error.status === 403) return failure("invalid_link", 401);
      return failure("unknown", 400);
    }

    // One-time use: drop the recovery marker and end all sessions (this device and others).
    await supabase.auth.signOut({ scope: "global" });
    const done = json({ ok: true });
    done.cookies.set(RECOVERY_COOKIE, "", { httpOnly: true, path: "/", maxAge: 0 });
    return done;
  } catch {
    return failure("unknown", 503);
  }
}
