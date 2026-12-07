"use client";

import { useCallback, useEffect, useRef, useTransition } from "react";
import { useRouter } from "next/navigation";

/** Returning to the tab refreshes at most this often, so switching tabs never hammers the database. */
const AUTO_REFRESH_MIN_INTERVAL_MS = 60_000;

/**
 * Re-reads the dashboard's server data (router.refresh) without a full page reload.
 *  - Manual: the Refresh button.
 *  - Automatic: when the person comes back to this tab after at least a minute away.
 * Pages that change dashboard data (drafting, sending, profile edits) land back here through navigation,
 * which already reads fresh data; a server action that changes it can also call revalidatePath("/dashboard").
 */
export function RefreshControl() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const lastRefreshAt = useRef<number | null>(null);

  const refresh = useCallback(() => {
    lastRefreshAt.current = Date.now();
    startTransition(() => router.refresh());
  }, [router]);

  useEffect(() => {
    lastRefreshAt.current = Date.now();
    const onVisible = () => {
      if (document.visibilityState !== "visible") return;
      const last = lastRefreshAt.current ?? 0;
      if (Date.now() - last >= AUTO_REFRESH_MIN_INTERVAL_MS) refresh();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [refresh]);

  return (
    <button
      type="button"
      className={`rf-dash__refresh${pending ? " is-pending" : ""}`}
      onClick={refresh}
      disabled={pending}
      aria-label={pending ? "Refreshing dashboard" : "Refresh dashboard"}
    >
      <svg width="15" height="15" viewBox="0 0 20 20" fill="none" aria-hidden="true">
        <path
          d="M16.25 10a6.25 6.25 0 1 1-1.9-4.45M16.25 3.5v3.25h-3.25"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      <span>{pending ? "Refreshing…" : "Refresh"}</span>
    </button>
  );
}
