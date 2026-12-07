import "./dashboard.css";

/** Mirrors the real layout so nothing jumps when the dashboard data arrives. */
export function DashboardSkeleton() {
  return (
    <div className="rf-dash" role="status" aria-busy="true" aria-live="polite">
      <span className="sr-only-status">Loading your dashboard…</span>

      <div className="rf-dash__welcome">
        <div className="rf-dash-skel-stack">
          <div className="rf-dash-skel rf-dash-skel--eyebrow" />
          <div className="rf-dash-skel rf-dash-skel--title" />
          <div className="rf-dash-skel rf-dash-skel--lede" />
        </div>
        <div className="rf-dash-skel rf-dash-skel--cta" />
      </div>

      <div className="rf-dash__metrics">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="rf-dash-skel rf-dash-skel--card" />
        ))}
      </div>

      <div className="rf-dash__split">
        <div className="rf-dash-skel rf-dash-skel--panel" />
        <div className="rf-dash-skel rf-dash-skel--panel" />
      </div>

      <div className="rf-dash__actions">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="rf-dash-skel rf-dash-skel--action" />
        ))}
      </div>
    </div>
  );
}
