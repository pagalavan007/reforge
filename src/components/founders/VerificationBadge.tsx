import { verificationInfo } from "./discover-format.mjs";
import "./discover.css";

type VerificationBadgeProps = {
  status: string | null | undefined;
  /** Optional lead-in such as "Founder", rendered as "Founder: Verified". */
  prefix?: string;
};

/** Verified / Needs review / Unverified. Anything unrecognised is shown as Unverified, never as Verified. */
export function VerificationBadge({ status, prefix }: VerificationBadgeProps) {
  const { label, tone } = verificationInfo(status);
  return (
    <span className={`rf-disc__badge rf-disc__badge--${tone}`}>
      {tone === "verified" && (
        <svg width="12" height="12" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <path d="m3.5 8.5 3 3 6-6.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      )}
      <span>
        {prefix ? `${prefix}: ` : ""}
        {label}
      </span>
    </span>
  );
}
