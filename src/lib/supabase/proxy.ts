import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getSupabaseEnv } from "./env";
import { REMEMBER_COOKIE, parseRemember, rememberCookieOptions, withSessionLifetime } from "./session-lifetime";

/** Pages that need a signed-in user. Matches the path itself and anything beneath it. */
const PROTECTED_PREFIXES = [
  "/onboarding",
  "/dashboard",
  "/discover",
  "/email-studio",
  "/outreach",
  "/profile",
  "/resume",
  "/settings",
];
const LOGIN_PATH = "/login";

function isProtectedPath(pathname: string): boolean {
  return PROTECTED_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}

/**
 * Keeps the Supabase session fresh. Server Components can't write cookies, so this runs on
 * every request, refreshes an expiring token and passes the new cookies on. Refreshed cookies
 * keep the lifetime chosen at sign-in (persistent when "Remember me" was on, session otherwise).
 */
export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });
  const { url, key } = getSupabaseEnv();
  const remember = parseRemember(request.cookies.get(REMEMBER_COOKIE)?.value);

  const supabase = createServerClient(url, key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(list, headers) {
        list.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        list.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, withSessionLifetime(options, remember)),
        );
        if (remember && list.length > 0) {
          response.cookies.set(REMEMBER_COOKIE, "1", rememberCookieOptions(true));
        }
        // Responses that carry auth cookies must not be cached by a CDN or shared proxy.
        Object.entries(headers).forEach(([k, v]) => response.headers.set(k, v));
      },
    },
  });

  // getClaims() verifies the token signature and refreshes it when needed.
  // Never use getSession() for this: it trusts the cookie without revalidating it.
  const { data } = await supabase.auth.getClaims();

  // Signed-out visitors are turned away from protected pages before anything renders.
  if (!data?.claims && isProtectedPath(request.nextUrl.pathname)) {
    const redirect = NextResponse.redirect(new URL(LOGIN_PATH, request.url));
    // Keep anything the refresh attempt wrote (for example cleared cookies) and the no-cache headers.
    response.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie));
    for (const name of ["cache-control", "expires", "pragma"]) {
      const value = response.headers.get(name);
      if (value) redirect.headers.set(name, value);
    }
    return redirect;
  }

  return response;
}
