import type { CookieOptions } from "@supabase/ssr";

/**
 * "Remember me" for the Supabase cookie session.
 *
 * The session itself stays in Supabase's own cookies (the browser client and the server
 * client/proxy read and write the same ones). All this module decides is how long those
 * cookies live:
 *   - remember on  : persistent cookies, REMEMBER_MAX_AGE seconds, renewed on every refresh
 *   - remember off : session cookies (no Max-Age/Expires), which the browser drops on close
 *
 * The choice is kept in one small, non-sensitive cookie (`rf-remember`, "1" or "0") so the
 * browser client, the proxy and the /auth/confirm route all apply the same rule. It holds no
 * token and grants nothing: changing it can only shorten or lengthen how long the browser
 * keeps cookies it already has. A missing cookie means "remember", which is also what existing
 * sessions had before this feature, so nobody is signed out by the upgrade.
 */
export const REMEMBER_COOKIE = "rf-remember";

/** 30 days, rolling: every token refresh re-issues the cookies with a fresh 30 days. */
export const REMEMBER_MAX_AGE = 30 * 24 * 60 * 60;

export function parseRemember(value: string | null | undefined): boolean {
  return value !== "0";
}

/**
 * Rewrites the lifetime on cookie options Supabase wants to write. Supabase marks deletions with
 * maxAge 0 (and, for compatibility, an expiry at the Unix epoch), so this stays deterministic
 * during Next.js prerendering without consulting the current time.
 */
export function withSessionLifetime(options: CookieOptions, remember: boolean): CookieOptions {
  const isDeletion =
    options.maxAge === 0 || (options.expires instanceof Date && options.expires.getTime() <= 0);
  if (isDeletion) return options;

  const next: CookieOptions = { ...options };
  if (remember) {
    next.maxAge = REMEMBER_MAX_AGE;
    delete next.expires;
  } else {
    delete next.maxAge;
    delete next.expires;
  }
  return next;
}

/** Options for the preference cookie itself. It lives exactly as long as the session cookies. */
export function rememberCookieOptions(remember: boolean): CookieOptions {
  return withSessionLifetime({ path: "/", sameSite: "lax", httpOnly: false }, remember);
}
