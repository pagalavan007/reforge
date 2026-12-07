import Link from "next/link";
import type { ReactNode } from "react";
import "./dashboard.css";

export function ArrowIcon({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path d="M2.5 8h10m0 0L8.5 4m4 4-4 4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

type DashboardSectionProps = {
  /** Editorial section number, e.g. "01". */
  index: string;
  title: string;
  /** Used to name the region for assistive tech. */
  id: string;
  link?: { href: string; label: string };
  children: ReactNode;
};

/** Shared frame: numbered serif heading, optional "see all" link, labelled region. */
export function DashboardSection({ index, title, id, link, children }: DashboardSectionProps) {
  const headingId = `rf-dash-${id}`;
  return (
    <section className="rf-dash__section" aria-labelledby={headingId}>
      <div className="rf-dash__section-head">
        <div className="rf-dash__section-titles">
          <span className="rf-dash__section-index" aria-hidden="true">
            {index}
          </span>
          <h2 id={headingId} className="rf-dash__section-title">
            {title}
          </h2>
        </div>
        {link && (
          <Link href={link.href} className="rf-dash__text-link">
            <span>{link.label}</span>
            <ArrowIcon />
          </Link>
        )}
      </div>
      {children}
    </section>
  );
}

/** Calm, accurate error block used by any section that could not load. */
export function SectionError({
  title,
  message,
  action,
}: {
  title: string;
  message: string;
  action?: { href: string; label: string };
}) {
  return (
    <div className="rf-dash__error" role="alert">
      <p className="rf-dash__error-title">{title}</p>
      <p className="rf-dash__error-copy">{message}</p>
      {action && (
        <div className="rf-dash__error-actions">
          <Link href={action.href} className="rf-dash__text-link">
            <span>{action.label}</span>
            <ArrowIcon />
          </Link>
        </div>
      )}
    </div>
  );
}
