import { parseCookieHeader, serializeCookieHeader } from "@supabase/ssr";
import {
  REMEMBER_COOKIE,
  parseRemember,
  rememberCookieOptions,
  withSessionLifetime,
} from "./session-lifetime";

/** Reads the current "remember me" choice in the browser (defaults to true). */
export function readRememberChoice(): boolean {
  if (typeof document === "undefined") return true;
  const found = parseCookieHeader(document.cookie).find(({ name }) => name === REMEMBER_COOKIE);
  return parseRemember(found?.value);
}

/** Stores the choice. Call this BEFORE signing in, so the new session cookies pick it up. */
export function writeRememberChoice(remember: boolean) {
  document.cookie = serializeCookieHeader(REMEMBER_COOKIE, remember ? "1" : "0", rememberCookieOptions(remember));
}

/**
 * Cookie adapter for the browser client. It does what the library's built-in document.cookie
 * adapter does, but applies the remember-me lifetime to every write, at the moment of the write
 * (the browser client is a singleton, so the choice has to be read per write, not at creation).
 */
export const browserCookieMethods = {
  getAll: () => parseCookieHeader(document.cookie),
  setAll: (cookies: { name: string; value: string; options: Parameters<typeof withSessionLifetime>[0] }[]) => {
    const remember = readRememberChoice();
    cookies.forEach(({ name, value, options }) => {
      document.cookie = serializeCookieHeader(name, value, withSessionLifetime(options, remember));
    });
  },
};
