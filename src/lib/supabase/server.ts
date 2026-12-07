import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { getSupabaseEnv } from "./env";
import { REMEMBER_COOKIE, parseRemember, rememberCookieOptions, withSessionLifetime } from "./session-lifetime";

/** Supabase client for Server Components, Server Actions and Route Handlers. Create one per request. */
export async function createClient() {
  const cookieStore = await cookies();
  const { url, key } = getSupabaseEnv();
  const remember = parseRemember(cookieStore.get(REMEMBER_COOKIE)?.value);

  return createServerClient(url, key, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll(list) {
        try {
          list.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, withSessionLifetime(options, remember)),
          );
          // Keep the preference cookie as long-lived as the session cookies it governs.
          if (remember && list.length > 0) {
            cookieStore.set(REMEMBER_COOKIE, "1", rememberCookieOptions(true));
          }
        } catch {
          /* Called from a Server Component, which can't write cookies. The proxy refreshes the session. */
        }
      },
    },
  });
}
