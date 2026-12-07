import { createBrowserClient } from "@supabase/ssr";
import { browserCookieMethods } from "./cookies-browser";
import { getSupabaseEnv } from "./env";

/** Supabase client for Client Components (runs in the browser). */
export function createClient() {
  const { url, key } = getSupabaseEnv();
  // Same cookies as before; only their lifetime now follows the "Remember me" choice.
  return createBrowserClient(url, key, { cookies: browserCookieMethods });
}
