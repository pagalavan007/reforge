import type { FounderMatch } from "@/lib/matching/founder-match.mjs";
import { normalize, tierLabel } from "@/lib/matching/founder-match.mjs";
import "./discover.css";

function overlapLine(text: string, matchedText: string, sourceLabel: string): string {
  const same = normalize(text) === matchedText;
  if (same) return `${text} — recorded in ${sourceLabel}.`;
  return `${text} — the record uses “${matchedText}” in ${sourceLabel}.`;
}

/**
 * The reasoning for one scored founder. Every line is an overlap the matcher found, or a field
 * that was missing. Nothing here is inferred beyond that.
 */
export function MatchDetails({ match }: { match: FounderMatch }) {
  const label = tierLabel(match);
  const scoreText = match.score == null ? "Not scored" : `${match.score}`;
  const extraGaps = match.gaps.filter((gap) => !match.factors.some((factor) => factor.note === gap));
  return (
    <section className="rf-disc__match" aria-label={`${label} for ${match.fullName || "this founder"}`}>
      <div className="rf-disc__match-head">
        <p className={`rf-disc__tier rf-disc__tier--${match.tier}`}>
          {label}
          {match.score != null && <span className="rf-disc__score">{scoreText}<span className="rf-disc__score-of"> / 100</span></span>}
        </p>
        <p className="rf-disc__confidence">Confidence: {match.confidence}</p>
      </div>

      <details className="rf-disc__why">
        <summary>Why this match</summary>

      {match.score != null && (
        <p className="rf-disc__match-note">
          Score uses {match.scoredWeight} of {match.totalWeight} weight. Factors with nothing to compare are left out, not counted as zero.
        </p>
      )}

      {match.strongest.length > 0 && (
        <p className="rf-disc__match-note">
          <span className="rf-disc__match-k">Strongest factors. </span>
          {match.strongest.join(", ")}.
        </p>
      )}

      <ul className="rf-disc__match-factors">
        {match.factors.map((factor) => (
          <li key={factor.id}>
            <p className="rf-disc__match-factor">
              {factor.label}
              {factor.score == null ? <span className="rf-disc__muted"> — not compared</span> : <span className="rf-disc__muted"> — {factor.score}</span>}
            </p>
            {factor.overlaps.length > 0 ? (
              <ul className="rf-disc__match-overlaps">
                {factor.overlaps.map((overlap) => (
                  <li key={`${factor.id}:${overlap.sourceId}:${overlap.text}`}>{overlapLine(overlap.text, overlap.matchedText, overlap.sourceLabel)}</li>
                ))}
              </ul>
            ) : (
              factor.note && <p className="rf-disc__muted">{factor.note}</p>
            )}
          </li>
        ))}
      </ul>

      {match.contextNotes.length > 0 && (
        <ul className="rf-disc__match-gaps">
          {match.contextNotes.map((note) => (
            <li key={note}>{note}</li>
          ))}
        </ul>
      )}

      {extraGaps.length > 0 && (
        <ul className="rf-disc__match-gaps">
          {extraGaps.map((gap) => (
            <li key={gap}>{gap}</li>
          ))}
        </ul>
      )}
      </details>
    </section>
  );
}
