import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { connection } from "next/server";
import { AUTH_ROUTES } from "@/components/auth/auth-routes";
import { DiscoverSkeleton } from "@/components/founders/DiscoverSkeleton";
import { FounderEmailDiscovery } from "@/components/founders/FounderEmailDiscovery";
import { ExternalLink, SourceDetails } from "@/components/founders/SourceDetails";
import { VerificationBadge } from "@/components/founders/VerificationBadge";
import { joinPlace, safeHttpUrl, uniqueSafeUrls, urlLabel } from "@/components/founders/discover-format.mjs";
import {
  DISCOVER_PATH,
  discoverHref,
  founderHref,
  parseDiscoverParams,
  type DiscoverParams,
  type RawSearchParams,
} from "@/components/founders/discover-params.mjs";
import "@/components/founders/discover.css";
import { getDirectoryFounder, getDirectoryStartup } from "@/lib/directory/read";
import { createClient } from "@/lib/supabase/server";
import type { DirectoryFounderAtStartup, DirectoryFounderWithStartups, DirectoryStartupOfFounder } from "@/types/directory";

export const metadata: Metadata = {
  title: "Founder profile — ReachForge",
  robots: { index: false, follow: false },
};

function BackLink({ params, label = "Back to search results" }: { params: DiscoverParams; label?: string }) {
  return (
    <Link href={discoverHref(params)} className="rf-disc__back">
      <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
        <path d="M13.5 8h-10m0 0 4-4m-4 4 4 4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      {label}
    </Link>
  );
}

function Message({
  params,
  title,
  children,
  tone = "neutral",
}: {
  params: DiscoverParams;
  title: string;
  children: React.ReactNode;
  tone?: "neutral" | "error";
}) {
  return (
    <div className="rf-disc">
      <BackLink params={params} />
      <div className={`rf-disc__state${tone === "error" ? " rf-disc__state--error" : ""}`} role={tone === "error" ? "alert" : "status"}>
        <p className="rf-disc__state-title">{title}</p>
        <div className="rf-disc__state-copy">{children}</div>
      </div>
    </div>
  );
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="rf-disc__fact">
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

function NotListed() {
  return <span className="rf-disc__muted">Not listed</span>;
}

function StartupSection({
  startup,
  founderSlug,
  cofounders,
  params,
}: {
  startup: DirectoryStartupOfFounder;
  founderSlug: string;
  /** Other founders of this startup; null when they could not be loaded. */
  cofounders: DirectoryFounderAtStartup[] | null;
  params: DiscoverParams;
}) {
  const website = safeHttpUrl(startup.website_url);
  const linkedin = safeHttpUrl(startup.linkedin_url);
  const industry = [startup.industry, startup.sub_industry].filter(Boolean).join(" · ");
  const location = joinPlace(startup.city, startup.state);

  return (
    <li className="rf-disc__profile-startup">
      <div className="rf-disc__profile-head">
        <div>
          <h3 className="rf-disc__name">{startup.name}</h3>
          <p className="rf-disc__role">{startup.role ?? "Role not listed"}</p>
        </div>
        <VerificationBadge status={startup.verification_status} prefix="Startup" />
      </div>
      <Link
        href={`/email-studio?founder=${encodeURIComponent(founderSlug)}&startup=${encodeURIComponent(startup.slug)}&returnTo=${encodeURIComponent(founderHref(founderSlug, params))}`}
        className="rf-disc__inline-link"
      >
        Draft an email
      </Link>

      {startup.description ? (
        <p className="rf-disc__desc">{startup.description}</p>
      ) : (
        <p className="rf-disc__muted">No description on record.</p>
      )}

      <dl className="rf-disc__facts">
        <Fact label="Industry">{industry || <NotListed />}</Fact>
        <Fact label="Location">{location ?? <NotListed />}</Fact>
        <Fact label="Stage">{startup.stage ?? <NotListed />}</Fact>
        <Fact label="Founded">{startup.founded_year ?? <NotListed />}</Fact>
      </dl>

      {(website || linkedin) && (
        <ul className="rf-disc__links">
          {website && (
            <li>
              <ExternalLink href={website} className="rf-disc__inline-link">
                Website · {urlLabel(website)}
              </ExternalLink>
            </li>
          )}
          {linkedin && (
            <li>
              <ExternalLink href={linkedin} className="rf-disc__inline-link">
                Company LinkedIn page
              </ExternalLink>
            </li>
          )}
        </ul>
      )}

      {cofounders === null ? (
        <p className="rf-disc__muted" role="status">
          Co-founders couldn’t be loaded right now.
        </p>
      ) : cofounders.length > 0 ? (
        <div className="rf-disc__mates">
          <p className="rf-disc__mates-label">Also at {startup.name}</p>
          <ul className="rf-disc__mates-list">
            {cofounders.map((mate) => (
              <li key={mate.slug}>
                <Link href={founderHref(mate.slug, params)}>{mate.full_name}</Link>
                {mate.role && <span className="rf-disc__muted"> · {mate.role}</span>}
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <p className="rf-disc__muted">No other founders are listed for this startup.</p>
      )}

      <SourceDetails
        open
        rows={[
          {
            label: `Role at ${startup.name}`,
            status: startup.link_verification_status,
            verifiedAt: startup.link_last_verified_at,
            urls: startup.link_source_urls,
          },
          {
            label: "Startup details",
            status: startup.verification_status,
            verifiedAt: startup.last_verified_at,
            urls: startup.source_urls,
            fieldSources: startup.field_sources,
          },
        ]}
      />
    </li>
  );
}

function Profile({
  founder,
  cofoundersByStartup,
  params,
}: {
  founder: DirectoryFounderWithStartups;
  cofoundersByStartup: Record<string, DirectoryFounderAtStartup[] | null>;
  params: DiscoverParams;
}) {
  const linkedin = safeHttpUrl(founder.linkedin_url);
  const otherProfiles = uniqueSafeUrls(founder.other_profile_urls).filter((url) => url !== linkedin);
  const place = joinPlace(founder.city, founder.state, founder.country);
  const roles = [...new Set(founder.startups.map((s) => s.role).filter((r): r is string => Boolean(r)))];

  return (
    <div className="rf-disc">
      <BackLink params={params} />

      <article className="rf-disc__profile" aria-labelledby="rf-disc-profile-name">
        <header className="rf-disc__head">
          <div className="rf-disc__profile-head">
            <div>
              <p className="rf-disc__eyebrow">Founder profile</p>
              <h1 id="rf-disc-profile-name" className="rf-disc__title">
                {founder.full_name}
              </h1>
              <p className="rf-disc__lede">
                {roles.length > 0
                  ? `${roles.join(" · ")}${founder.startups.length === 1 ? ` at ${founder.startups[0].name}` : ""}`
                  : "Role not listed"}
              </p>
            </div>
            <VerificationBadge status={founder.verification_status} prefix="Founder" />
          </div>
        </header>

        <section className="rf-disc__panel" aria-labelledby="rf-disc-about">
          <h2 id="rf-disc-about" className="rf-disc__section-title">
            About
          </h2>
          {founder.bio ? <p className="rf-disc__bio">{founder.bio}</p> : <p className="rf-disc__muted">No biography on record.</p>}
          <dl className="rf-disc__facts">
            <Fact label="Based in">{place ?? <NotListed />}</Fact>
            <Fact label="Public profiles">
              {linkedin || otherProfiles.length > 0 ? (
                <ul className="rf-disc__links">
                  {linkedin && (
                    <li>
                      <ExternalLink href={linkedin} className="rf-disc__inline-link">
                        LinkedIn profile
                      </ExternalLink>
                    </li>
                  )}
                  {otherProfiles.map((url) => (
                    <li key={url}>
                      <ExternalLink href={url} className="rf-disc__inline-link">
                        {urlLabel(url)}
                      </ExternalLink>
                    </li>
                  ))}
                </ul>
              ) : (
                <span className="rf-disc__muted">No public profile link on record</span>
              )}
            </Fact>
          </dl>
          <SourceDetails
            open
            rows={[
              {
                label: "Founder profile",
                status: founder.verification_status,
                verifiedAt: founder.last_verified_at,
                urls: founder.source_urls,
                fieldSources: founder.field_sources,
              },
            ]}
          />
        </section>

        <FounderEmailDiscovery founderSlug={founder.slug} founderName={founder.full_name} />

        <section className="rf-disc__panel" aria-labelledby="rf-disc-startups">
          <h2 id="rf-disc-startups" className="rf-disc__section-title">
            {founder.startups.length === 1 ? "Startup" : "Startups"}
          </h2>
          {founder.startups.length > 0 ? (
            <ul className="rf-disc__profile-startups">
              {founder.startups.map((startup) => {
                const all = cofoundersByStartup[startup.id];
                return (
                  <StartupSection
                    key={startup.id}
                    startup={startup}
                    founderSlug={founder.slug}
                    cofounders={all ? all.filter((mate) => mate.slug !== founder.slug) : null}
                    params={params}
                  />
                );
              })}
            </ul>
          ) : (
            <p className="rf-disc__muted">This founder isn’t linked to a startup yet.</p>
          )}
        </section>

        <BackLink params={params} />
      </article>
    </div>
  );
}

function NotFound({ params }: { params: DiscoverParams }) {
  return (
    <Message params={params} title="We couldn’t find that founder">
      <p>This link may be out of date, or the profile was removed from the directory.</p>
      <p>
        <Link href={DISCOVER_PATH} className="rf-disc__inline-link">
          Browse all founders
        </Link>
      </p>
    </Message>
  );
}

async function FounderContent({
  paramsPromise,
  searchParams,
}: {
  paramsPromise: Promise<{ slug: string }>;
  searchParams: Promise<RawSearchParams>;
}) {
  await connection();
  const [{ slug }, rawSearch] = await Promise.all([paramsPromise, searchParams]);
  const params = parseDiscoverParams(rawSearch);

  const supabase = await createClient();
  // getClaims() verifies the token's signature; the (app) layout is the first line of defence, this is the second.
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims?.sub) redirect(AUTH_ROUTES.login);

  // Runs as the signed-in person, so Row Level Security applies.
  const result = await getDirectoryFounder(slug);

  if (!result.ok) {
    if (result.reason === "invalid") return <NotFound params={params} />;
    if (result.reason === "session") {
      return (
        <Message params={params} title="Your session needs a refresh" tone="error">
          <p>We couldn’t confirm your sign-in, so this profile wasn’t loaded.</p>
          <p>
            <Link href={AUTH_ROUTES.login} className="rf-disc__inline-link">
              Sign in again
            </Link>
          </p>
        </Message>
      );
    }
    if (result.reason === "unavailable") {
      return (
        <Message params={params} title="Founder discovery isn’t set up yet" tone="error">
          <p>The directory database needs the latest Set 7A and Set 7B migrations before profiles can be shown.</p>
        </Message>
      );
    }
    return (
      <Message params={params} title="This profile didn’t load" tone="error">
        <p>Something went wrong on our side. Go back to your results and try again.</p>
      </Message>
    );
  }

  if (!result.data) return <NotFound params={params} />;
  const founder = result.data;

  // Co-founders of each startup: one small lookup per startup (a founder has a handful at most). A failed lookup
  // only hides that startup's co-founder list; the profile itself is still shown.
  const entries = await Promise.all(
    founder.startups.map(async (startup) => {
      const res = await getDirectoryStartup(startup.slug);
      return [startup.id, res.ok && res.data ? res.data.founders : null] as const;
    }),
  );
  const cofoundersByStartup: Record<string, DirectoryFounderAtStartup[] | null> = Object.fromEntries(entries);

  return <Profile founder={founder} cofoundersByStartup={cofoundersByStartup} params={params} />;
}

export default function FounderProfilePage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<RawSearchParams>;
}) {
  return (
    <Suspense fallback={<DiscoverSkeleton />}>
      <FounderContent paramsPromise={params} searchParams={searchParams} />
    </Suspense>
  );
}
