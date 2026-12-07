import type { CSSProperties } from "react";

/**
 * Four small typographic vignettes, one per stage. Illustrative sample content,
 * decorative only (aria-hidden); no dashboard chrome, no borders around them.
 */

export function ResumeVisual() {
  const lines = ["w90", "w72 mark", "w84", "w60", "w78 mark", "w50", "w68 mark"];
  return (
    <div className="rf-vis rf-vis--resume" aria-hidden="true">
      <div className="rf-doc">
        <span className="rf-doc__scan" />
        <span className="rf-doc__name" />
        {lines.map((l, i) => (
          <span key={i} className={`rf-doc__line ${l}`} />
        ))}
      </div>
      <ul className="rf-read">
        <li>Skills</li>
        <li>Experience</li>
        <li>Interests</li>
      </ul>
    </div>
  );
}

const FOUNDERS = [
  { name: "Aarav Mehta", meta: "Fintech · Bengaluru", w: "92%" },
  { name: "Nisha Rao", meta: "HealthTech · Hyderabad", w: "81%" },
  { name: "Kabir Sethi", meta: "AgriTech · Pune", w: "74%" },
];

export function FoundersVisual() {
  return (
    <div className="rf-vis rf-vis--rank" aria-hidden="true">
      <p className="rf-vis__cap">Closest to your profile</p>
      <ol className="rf-rank">
        {FOUNDERS.map((f) => (
          <li key={f.name}>
            <div>
              <span className="rf-rank__name">{f.name}</span>
              <span className="rf-rank__meta">{f.meta}</span>
            </div>
            <i style={{ "--w": f.w } as CSSProperties} />
          </li>
        ))}
      </ol>
    </div>
  );
}

export function ConnectionVisual() {
  return (
    <div className="rf-vis rf-vis--trace" aria-hidden="true">
      <div className="rf-trace">
        <span>You</span>
        <i />
        <span className="rf-trace__mid">IIT Madras</span>
        <i />
        <span>Aarav</span>
      </div>
      <ul className="rf-points">
        <li>Both drawn to credit access for small merchants</li>
        <li>He wrote about UPI adoption last month</li>
        <li>A shared alumni network to mention</li>
      </ul>
    </div>
  );
}

export function EmailVisual() {
  return (
    <div className="rf-vis rf-vis--draft" aria-hidden="true">
      <p className="rf-draft__subject">Your note on UPI access for small merchants</p>
      <p className="rf-draft__body">
        Hi Aarav, I read your recent post on bringing credit to neighbourhood
        merchants. As a final-year student who has built&hellip;<span className="rf-caret" />
      </p>
      <div className="rf-draft__tools">
        <span>Warmer</span>
        <span>Shorter</span>
        <span className="is-on">More specific</span>
      </div>
      <p className="rf-draft__ready">
        <i /> Ready to send
      </p>
    </div>
  );
}
