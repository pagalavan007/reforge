"use client";

import { useSyncExternalStore } from "react";

/**
 * Copyright year. With cacheComponents enabled, reading the current date while
 * prerendering is an error (and would go stale in a prerendered page). During
 * server render and hydration React uses the fixed fallback; once hydrated it
 * switches to the visitor's real year, with no hydration mismatch.
 */
const FALLBACK_YEAR = 2026;
const subscribe = () => () => {};
const clientYear = () => new Date().getFullYear();
const serverYear = () => FALLBACK_YEAR;

export function CurrentYear() {
  const year = useSyncExternalStore(subscribe, clientYear, serverYear);
  return <>{year}</>;
}
