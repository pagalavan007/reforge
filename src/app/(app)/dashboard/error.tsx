"use client";

import Link from "next/link";
import "@/components/dashboard/dashboard.css";

/**
 * Route-level error boundary for /dashboard. It renders inside the authenticated layout, so the
 * sidebar stays in place. This version of Next.js passes `retry` (not `reset`).
 * Raw error details are never shown to the person.
 */
export default function DashboardError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <div className="rf-dash rf-dash__page-error">
      <div className="rf-dash__error" role="alert">
        <p className="rf-dash__error-title">Your dashboard didn’t load.</p>
        <p className="rf-dash__error-copy">
          Something went wrong on our side. Your profile and account are unaffected. Try again, or jump straight to
          another part of your workspace.
        </p>
        <div className="rf-dash__error-actions">
          <button type="button" className="rf-btn rf-btn--secondary rf-btn--md rf-dash__retry" onClick={() => retry()}>
            <span className="rf-btn__label">Try again</span>
          </button>
          <Link href="/discover" className="rf-dash__text-link">
            <span>Discover Founders</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
