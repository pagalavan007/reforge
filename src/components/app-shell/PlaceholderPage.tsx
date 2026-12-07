import Link from "next/link";

type PlaceholderPageProps = {
  eyebrow: string;
  title: string;
  description: string;
  upcomingNote: string;
  actionHref?: string;
  actionLabel?: string;
};

/**
 * Minimal editorial placeholder for authenticated routes whose feature sets are scheduled next.
 */
export function PlaceholderPage({
  eyebrow,
  title,
  description,
  upcomingNote,
  actionHref,
  actionLabel,
}: PlaceholderPageProps) {
  return (
    <div className="rf-app-page">
      <header className="rf-app-page__head">
        <p className="rf-app-page__eyebrow">
          <span>{eyebrow}</span>
          <span className="rf-app-page__badge">Upcoming</span>
        </p>
        <h1 className="rf-app-page__title">{title}</h1>
        <p className="rf-app-page__lede">{description}</p>
      </header>

      <section className="rf-app-page__panel" aria-label={`${title} preview`}>
        <h2 className="rf-app-page__panel-title">Scheduled for a future set</h2>
        <p className="rf-app-page__panel-copy">{upcomingNote}</p>
        {actionHref && actionLabel && (
          <div className="rf-app-page__actions">
            <Link href={actionHref} className="rf-btn rf-btn--secondary rf-btn--md">
              <span className="rf-btn__label">{actionLabel}</span>
            </Link>
          </div>
        )}
      </section>
    </div>
  );
}
