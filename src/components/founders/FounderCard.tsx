import Link from "next/link";
import type { FounderMatch } from "@/lib/matching/founder-match.mjs";
import type { DirectoryFounderCard, DirectoryTeammate } from "@/types/directory";
import { joinPlace, safeHttpUrl } from "./discover-format.mjs";
import { founderHref, type DiscoverParams } from "./discover-params.mjs";
import { MatchDetails } from "./MatchDetails";
import { ExternalLink, SourceDetails } from "./SourceDetails";
import { VerificationBadge } from "./VerificationBadge";
import { SaveFounderButton } from "./SaveFounderButton";
import "./discover.css";

type FounderCardProps = {
  card: DirectoryFounderCard;
  /** Every founder of this startup, including this one (this one is filtered out here). */
  teammates: DirectoryTeammate[];
  /** The current search, carried into profile links so "Back to search results" restores it. */
  params: DiscoverParams;
  /** Present on recommended and relevance-sorted cards. Omitted for the plain directory listing. */
  match?: FounderMatch | null;
  saved?: boolean;
};

function ExternalIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path
        d="M6 3.5H3.5v9h9V10M9.5 3h3.5v3.5M13 3 7.5 8.5"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/**
 * One founder at one startup. A founder linked to two startups appears on two cards, and a startup with
 * several founders appears on several cards, each naming the others. Every optional field is skipped
 * when it is not on record; nothing is filled in.
 */
export function FounderCard({ card, teammates, params, match, saved = false }: FounderCardProps) {
  const headingId = `rf-disc-card-${card.founder_id}-${card.startup_id}`;
  const profileHref = founderHref(card.founder_slug, params);
  const others = teammates.filter((mate) => mate.founder_slug !== card.founder_slug);
  const linkedin = safeHttpUrl(card.founder_linkedin_url);
  const website = safeHttpUrl(card.startup_website_url);
  const industry = [card.industry, card.sub_industry].filter(Boolean).join(" · ");
  const location = joinPlace(card.startup_city, card.startup_state);
  const chips = [
    industry ? { key: "industry", label: "Industry", value: industry } : null,
    location ? { key: "location", label: "Location", value: location } : null,
    card.stage ? { key: "stage", label: "Stage", value: card.stage } : null,
    card.founded_year ? { key: "founded", label: "Founded", value: String(card.founded_year) } : null,
  ].filter((chip): chip is { key: string; label: string; value: string } => chip !== null);

  return (
    <article className="rf-disc__card" aria-labelledby={headingId}>
      <header className="rf-disc__card-head">
        <div className="rf-disc__who">
          <h3 id={headingId} className="rf-disc__name">
            <Link href={profileHref}>{card.full_name}</Link>
          </h3>
          <p className="rf-disc__role">
            <span>{card.role ?? "Role not listed"}</span>
            <span className="rf-disc__role-at" aria-hidden="true">
              {" · "}
            </span>
            <span className="rf-disc__sr"> at </span>
            <span>{card.startup_name}</span>
          </p>
        </div>
        <VerificationBadge status={card.founder_verification_status} prefix="Founder" />
      </header>

      <div className="rf-disc__startup">
        <p className="rf-disc__startup-name">
          <span>{card.startup_name}</span>
          {website && (
            <ExternalLink href={website} className="rf-disc__inline-link">
              Website <ExternalIcon />
            </ExternalLink>
          )}
        </p>
        {card.startup_description ? (
          <p className="rf-disc__desc">{card.startup_description}</p>
        ) : (
          <p className="rf-disc__muted">No description on record.</p>
        )}
        {chips.length > 0 ? (
          <dl className="rf-disc__chips">
            {chips.map((chip) => (
              <div key={chip.key} className="rf-disc__chip">
                <dt className="rf-disc__sr">{chip.label}</dt>
                <dd>{chip.value}</dd>
              </div>
            ))}
          </dl>
        ) : (
          <p className="rf-disc__muted">Industry and location not listed.</p>
        )}
      </div>

      {others.length > 0 && (
        <div className="rf-disc__mates">
          <p className="rf-disc__mates-label">Also at {card.startup_name}</p>
          <ul className="rf-disc__mates-list">
            {others.map((mate) => (
              <li key={mate.founder_slug}>
                <Link href={founderHref(mate.founder_slug, params)}>{mate.full_name}</Link>
                {mate.role && <span className="rf-disc__muted"> · {mate.role}</span>}
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="rf-disc__card-actions">
        <Link href={profileHref} className="rf-disc__primary-link">
          View profile
          <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <path d="M2.5 8h10m0 0L8.5 4m4 4-4 4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </Link>
        {linkedin ? (
          <ExternalLink href={linkedin} className="rf-disc__inline-link">
            LinkedIn profile <ExternalIcon />
          </ExternalLink>
        ) : (
          <span className="rf-disc__muted">No public profile link on record</span>
        )}
        <Link
          href={`/email-studio?founder=${encodeURIComponent(card.founder_slug)}&startup=${encodeURIComponent(card.startup_slug)}&returnTo=${encodeURIComponent(profileHref)}`}
          className="rf-disc__inline-link"
        >
          Draft an email
        </Link>
        <SaveFounderButton founderId={card.founder_id} initialSaved={saved} />
      </div>

      {match && <MatchDetails match={match} />}

      <SourceDetails
        rows={[
          {
            label: "Founder profile",
            status: card.founder_verification_status,
            verifiedAt: card.founder_last_verified_at,
            urls: card.founder_source_urls,
          },
          {
            label: `Role at ${card.startup_name}`,
            status: card.link_verification_status,
            verifiedAt: card.link_last_verified_at,
            urls: card.link_source_urls,
          },
          {
            label: "Startup details",
            status: card.startup_verification_status,
            verifiedAt: card.startup_last_verified_at,
            urls: card.startup_source_urls,
          },
        ]}
      />
    </article>
  );
}
