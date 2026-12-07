/**
 * Transition into the next section (Palette B: midnight, emerald, champagne).
 * Placeholder header only. The real "How it works" section should replace this
 * and keep id="how-it-works".
 */
export function SectionBridge() {
  return (
    <div id="how-it-works" className="rf-bridge">
      <div className="rf-bridge__bg" aria-hidden="true">
        <div className="rf-grain" />
      </div>
      <div className="rf-bridge__inner">
        <p className="rf-bridge__label">
          <span />
          How it works
        </p>
        <p className="rf-bridge__statement">
          Good outreach begins with knowing exactly who you are writing to.
        </p>
      </div>
    </div>
  );
}
