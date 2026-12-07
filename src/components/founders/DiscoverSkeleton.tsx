import "./discover.css";

/** Placeholder cards shown while the results load. Mirrors the real grid so nothing jumps. */
export function ResultsSkeleton({ cards = 4 }: { cards?: number }) {
  return (
    <div className="rf-disc__results" role="status" aria-busy="true" aria-live="polite">
      <span className="rf-disc__sr">Loading founders…</span>
      <div className="rf-disc-skel rf-disc-skel--count" />
      <div className="rf-disc__grid" aria-hidden="true">
        {Array.from({ length: cards }, (_, i) => (
          <div key={i} className="rf-disc-skel rf-disc-skel--card" />
        ))}
      </div>
    </div>
  );
}

/** Whole-page placeholder: heading, filter bar and cards. */
export function DiscoverSkeleton() {
  return (
    <div className="rf-disc" role="status" aria-busy="true" aria-live="polite">
      <span className="rf-disc__sr">Loading Discover Founders…</span>
      <div className="rf-disc__head" aria-hidden="true">
        <div className="rf-disc-skel rf-disc-skel--eyebrow" />
        <div className="rf-disc-skel rf-disc-skel--title" />
        <div className="rf-disc-skel rf-disc-skel--lede" />
      </div>
      <div className="rf-disc-skel rf-disc-skel--filters" aria-hidden="true" />
      <div className="rf-disc__grid" aria-hidden="true">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="rf-disc-skel rf-disc-skel--card" />
        ))}
      </div>
    </div>
  );
}
