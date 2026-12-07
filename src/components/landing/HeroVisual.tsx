/**
 * Hero product preview — a single, quiet sheet showing the ReachForge flow on
 * one sample founder: discover -> understand the connection -> write the email.
 * Typographic rather than widget-driven; a thin ice-blue thread links the steps
 * and ends in the only red node. Data is illustrative sample content.
 */
export function HeroVisual() {
  return (
    <aside className="rf-preview" aria-label="Sample preview of the ReachForge flow">
      <header className="rf-preview__head">
        <span>Sample brief</span>
        <span className="rf-preview__live">
          <i /> Live match
        </span>
      </header>

      <ol className="rf-flow">
        <span className="rf-flow__pulse" aria-hidden="true" />

        <li className="rf-step" style={{ animationDelay: "0.7s" }}>
          <p className="rf-label">
            <b>01</b> Discover
          </p>
          <div className="rf-founder">
            <span className="rf-avatar">AM</span>
            <div>
              <p className="rf-founder__name">Aarav Mehta</p>
              <p className="rf-founder__role">Co-founder &amp; CEO · Finflow</p>
            </div>
            <span className="rf-fit">Strong fit</span>
          </div>
          <p className="rf-meta">Fintech · Seed · Bengaluru</p>
        </li>

        <li className="rf-step" style={{ animationDelay: "0.9s" }}>
          <p className="rf-label">
            <b>02</b> Understand
          </p>
          <div className="rf-path">
            <span>You</span>
            <i />
            <span>Meera S.</span>
            <i />
            <span>Aarav</span>
          </div>
          <p className="rf-meta">Shared: IIT Madras · 1 mutual connection</p>
        </li>

        <li className="rf-step rf-step--last" style={{ animationDelay: "1.1s" }}>
          <p className="rf-label">
            <b>03</b> Write
          </p>
          <p className="rf-mail__subject">Your work on UPI credit for small merchants</p>
          <p className="rf-mail__body">
            Hi Aarav, I read your note on making credit simpler for neighbourhood
            merchants. I’m a final-year student who has been building&hellip;
          </p>
          <p className="rf-meta">Personalised from 3 signals</p>
        </li>
      </ol>
    </aside>
  );
}
