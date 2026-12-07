"use client";

import Link from "next/link";
import "@/components/founders/discover.css";

/**
 * Route-level error boundary for /discover and founder profiles. It renders inside the authenticated layout,
 * so the sidebar stays in place. This version of Next.js passes `retry` (not `reset`).
 * Raw error details are never shown to the person.
 */
export default function DiscoverError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <div className="rf-disc">
      <div className="rf-disc__state rf-disc__state--error" role="alert">
        <p className="rf-disc__state-title">Founder discovery didn’t load.</p>
        <div className="rf-disc__state-copy">
          <p>
            Something went wrong on our side. Your account and profile are unaffected. Try again, or head back to your
            dashboard.
          </p>
        </div>
        <div className="rf-disc__form-actions">
          <button type="button" className="rf-btn rf-btn--secondary rf-btn--md rf-disc__retry" onClick={() => retry()}>
            <span className="rf-btn__label">Try again</span>
          </button>
          <Link href="/dashboard" className="rf-disc__inline-link">
            Go to dashboard
          </Link>
        </div>
      </div>
    </div>
  );
}
