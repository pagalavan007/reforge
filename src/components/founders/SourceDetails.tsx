import { countVerified, fieldLabel, formatVerifiedDate, uniqueSafeUrls, urlLabel } from "./discover-format.mjs";
import { VerificationBadge } from "./VerificationBadge";
import "./discover.css";

export type SourceRow = {
  /** What the record is, e.g. "Founder profile", "Role at Razorpay", "Startup details". */
  label: string;
  status: string;
  verifiedAt: string | null;
  urls: string[];
  /** Per-field evidence ({ "city": ["https://…"] }); only shown when provided. */
  fieldSources?: Record<string, string[]>;
};

type SourceDetailsProps = {
  rows: SourceRow[];
  /** Start expanded (used on the profile page). */
  open?: boolean;
};

/** External links open in a new tab without leaking the referrer, and are never followed by crawlers. */
export function ExternalLink({ href, children, className }: { href: string; children: React.ReactNode; className?: string }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer nofollow" className={className}>
      {children}
    </a>
  );
}

function SourceLinks({ urls }: { urls: string[] }) {
  const safe = uniqueSafeUrls(urls);
  if (safe.length === 0) return <p className="rf-disc__muted">No source recorded.</p>;
  return (
    <ul className="rf-disc__source-links">
      {safe.map((url) => (
        <li key={url}>
          <ExternalLink href={url}>{urlLabel(url)}</ExternalLink>
        </li>
      ))}
    </ul>
  );
}

/**
 * "Sources & verification": for each record behind what is shown (the person, their role, the startup) its
 * verification status, when it was last checked, and the pages it was read from. Uses native <details>, so
 * it needs no JavaScript.
 */
export function SourceDetails({ rows, open = false }: SourceDetailsProps) {
  const verified = countVerified(rows.map((row) => row.status));
  return (
    <details className="rf-disc__sources" open={open || undefined}>
      <summary className="rf-disc__sources-summary">
        <span>Sources &amp; verification</span>
        <span className="rf-disc__sources-count">
          {verified} of {rows.length} verified
        </span>
      </summary>
      <ul className="rf-disc__source-list">
        {rows.map((row) => {
          const checked = formatVerifiedDate(row.verifiedAt);
          const fields = Object.entries(row.fieldSources ?? {})
            .map(([key, urls]) => [key, uniqueSafeUrls(urls)] as const)
            .filter(([, urls]) => urls.length > 0);
          return (
            <li key={row.label} className="rf-disc__source-item">
              <div className="rf-disc__source-head">
                <span className="rf-disc__source-label">{row.label}</span>
                <VerificationBadge status={row.status} />
              </div>
              <p className="rf-disc__source-date">{checked ? `Last checked ${checked}` : "Not yet checked"}</p>
              <SourceLinks urls={row.urls} />
              {fields.length > 0 && (
                <dl className="rf-disc__fields">
                  {fields.map(([key, urls]) => (
                    <div key={key} className="rf-disc__field-row">
                      <dt>{fieldLabel(key)}</dt>
                      <dd>
                        <ul className="rf-disc__source-links">
                          {urls.map((url) => (
                            <li key={url}>
                              <ExternalLink href={url}>{urlLabel(url)}</ExternalLink>
                            </li>
                          ))}
                        </ul>
                      </dd>
                    </div>
                  ))}
                </dl>
              )}
            </li>
          );
        })}
      </ul>
    </details>
  );
}
