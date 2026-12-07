import Link from "next/link";
import { connection } from "next/server";
import { AUTH_ROUTES } from "@/components/auth/auth-routes";
import { loadProfile } from "@/components/onboarding/profile-storage";
import { searchDirectoryFounderCards } from "@/lib/directory/read";
import { listFounderCards } from "@/lib/directory/directory-core.mjs";
import { loadFounderBios, withFounderBios } from "@/lib/matching/founder-bios.mjs";
import {
  backgroundFromSaved,
  matchKey,
  profileReadiness,
  profileDirectorySearchTerms,
  rankFounderCards,
  recommendFounders,
  type FounderMatch,
} from "@/lib/matching/founder-match.mjs";
import { createClient } from "@/lib/supabase/server";
import type { DirectoryFailureReason, DirectoryFounderCard, DirectoryFounderCardFilters, DirectoryTeammate } from "@/types/directory";
import { FounderCard } from "./FounderCard";
import { Pagination } from "./Pagination";
import {
  DISCOVER_PAGE_SIZE,
  DISCOVER_PATH,
  discoverHref,
  hasActiveFilters,
  pageWindow,
  toCardFilters,
  type DiscoverParams,
} from "./discover-params.mjs";
import "./discover.css";

/** Candidate queries page through all matching cards up to this high safety ceiling. */
const MATCH_PAGE_SIZE = 100;
const MAX_MATCH_CANDIDATES = 10000;

async function readAllMatchingCards(supabase: Awaited<ReturnType<typeof createClient>>, filters: DirectoryFounderCardFilters) {
  const first = await listFounderCards(supabase, { ...filters, limit: MATCH_PAGE_SIZE, offset: 0 });
  if (!first.ok) return { result: first, capped: false };
  const total = first.data.total;
  const pageCount = total === null ? 1 : Math.max(1, Math.ceil(total / MATCH_PAGE_SIZE));
  const pagesToRead = Math.min(pageCount, Math.ceil(MAX_MATCH_CANDIDATES / MATCH_PAGE_SIZE));
  const rest = [];
  for (let start = 1; start < pagesToRead; start += 10) {
    const batch = await Promise.all(Array.from({ length: Math.min(10, pagesToRead - start) }, (_, index) =>
      listFounderCards(supabase, { ...filters, limit: MATCH_PAGE_SIZE, offset: (start + index) * MATCH_PAGE_SIZE }),
    ));
    rest.push(...batch);
    const failedPage = batch.find((page) => !page.ok);
    if (failedPage) return { result: failedPage, capped: false };
  }
  const reads = [first, ...rest] as const;
  const cards = new Map<string, DirectoryFounderCard>();
  const teammates = new Map<string, Map<string, DirectoryTeammate>>();
  let teammatesLoaded = true;
  for (const read of reads) {
    if (!read.ok) continue;
    for (const card of read.data.items) cards.set(cardKey(card), card);
    for (const [startupId, rows] of Object.entries(read.data.teammates)) {
      const group = teammates.get(startupId) ?? new Map<string, DirectoryTeammate>();
      for (const row of rows) group.set(row.founder_slug, row);
      teammates.set(startupId, group);
    }
    teammatesLoaded &&= read.data.teammatesLoaded;
  }
  const capped = total === null ? first.data.items.length === MATCH_PAGE_SIZE : total > cards.size;
  return {
    result: { ok: true as const, data: { items: [...cards.values()], total: cards.size, teammates: Object.fromEntries([...teammates].map(([id, rows]) => [id, [...rows.values()]])), teammatesLoaded } },
    capped,
  };
}

function StateMessage({
  tone = "neutral",
  title,
  children,
}: {
  tone?: "neutral" | "error";
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className={`rf-disc__state${tone === "error" ? " rf-disc__state--error" : ""}`} role={tone === "error" ? "alert" : "status"}>
      <p className="rf-disc__state-title">{title}</p>
      <div className="rf-disc__state-copy">{children}</div>
    </div>
  );
}

/** Calm, accurate error copy. Raw database errors are never shown. */
function ResultsError({ reason, params }: { reason: DirectoryFailureReason; params: DiscoverParams }) {
  if (reason === "unavailable") {
    return (
      <StateMessage tone="error" title="Founder discovery isn’t set up yet">
        <p>
          The directory database needs the latest Set 7A and Set 7B migrations before founders can be listed. Nothing
          is wrong with your account.
        </p>
      </StateMessage>
    );
  }
  if (reason === "session") {
    return (
      <StateMessage tone="error" title="Your session needs a refresh">
        <p>We couldn’t confirm your sign-in, so the directory wasn’t loaded.</p>
        <p>
          <Link href={AUTH_ROUTES.login} className="rf-disc__inline-link">
            Sign in again
          </Link>
        </p>
      </StateMessage>
    );
  }
  return (
    <StateMessage tone="error" title="Founders didn’t load">
      <p>Something went wrong on our side. Your search and filters are kept in the address bar.</p>
      <p>
        <a href={discoverHref(params)} className="rf-disc__inline-link">
          Reload this page
        </a>
      </p>
    </StateMessage>
  );
}

function ProfileMatchNote({
  tone = "neutral",
  title,
  children,
}: {
  tone?: "neutral" | "error";
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className={`rf-disc__reco${tone === "error" ? " rf-disc__reco--error" : ""}`} aria-label="Personalized recommendations">
      <p className="rf-disc__eyebrow">Recommended for you</p>
      <h2 className="rf-disc__section-title">{title}</h2>
      <div className="rf-disc__state-copy">{children}</div>
    </section>
  );
}

function cardKey(card: DirectoryFounderCard): string {
  return `${card.founder_id}:${card.startup_id}`;
}

async function rankCards(
  supabase: Awaited<ReturnType<typeof createClient>>,
  cards: DirectoryFounderCard[],
  background: ReturnType<typeof backgroundFromSaved>,
  options: { projectsUnavailable?: boolean },
) {
  const bios = await loadFounderBios(
    supabase as never,
    cards.map((card) => card.founder_id),
  );
  const ranked = rankFounderCards(background, withFounderBios(cards, bios.bios), {
    projectsUnavailable: options.projectsUnavailable,
    biographyUnread: !bios.ok,
  });
  const byKey = new Map(ranked.map((match) => [matchKey(match), match]));
  return { ranked, byKey, biosFailed: !bios.ok };
}

/**
 * The results region: loads one page of founder cards as the signed-in person (so Row Level Security applies)
 * and renders the error, empty, "past the last page" or results state, with a count and pagination.
 * Relevance sorting and the recommendation block reuse that same read, then score it locally.
 */
export async function DiscoverResults({ params }: { params: DiscoverParams }) {
  await connection();
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = typeof claims?.claims?.sub === "string" ? claims.claims.sub : "";

  const profileResult = userId ? await loadProfile(supabase, userId) : { ok: false as const, message: "Your session needs a refresh." };
  const saved = profileResult.ok ? profileResult.saved : null;
  const background = saved ? backgroundFromSaved(saved) : null;
  const readiness = background ? profileReadiness(background) : null;
  const canRank = Boolean(readiness?.ready && background);
  const browseMode = params.mode === "browse" || hasActiveFilters(params);
  const wantRelevance = params.sort === "relevance";
  const ranking = wantRelevance && canRank;
  const showRecommendations = !browseMode && canRank && params.page === 1;
  let candidateSearchCapped = false;
  let result: Awaited<ReturnType<typeof searchDirectoryFounderCards>>;

  if (ranking || showRecommendations) {
    if (!background) {
      result = { ok: true, data: { items: [], total: 0, teammates: {}, teammatesLoaded: true } };
    } else {
      const profileTerms = profileDirectorySearchTerms(background, 32);
      const candidateFilters = { ...toCardFilters(params), ...(params.q ? {} : { searchAny: profileTerms }) };
      const candidateRead = await readAllMatchingCards(supabase, candidateFilters);
      result = candidateRead.result as typeof result;
      candidateSearchCapped = candidateRead.capped;
    }
  } else if (browseMode) {
    result = await searchDirectoryFounderCards(toCardFilters(params));
  } else {
    result = { ok: true, data: { items: [], total: 0, teammates: {}, teammatesLoaded: true } };
  }

  const poolResult = showRecommendations ? result : null;

  const matchOptions = { projectsUnavailable: profileResult.ok && profileResult.extendedColumnsMissing === true };
  let listMatches = new Map<string, FounderMatch>();
  let recommendations: FounderMatch[] = [];
  let recommendCards = new Map<string, DirectoryFounderCard>();
  let recommendMates: Record<string, DirectoryTeammate[]> = {};
  let biosFailed = false;
  let poolCapped = false;

  if (result.ok && ranking && background) {
    const ranked = await rankCards(supabase, result.data.items, background, matchOptions);
    listMatches = ranked.byKey;
    biosFailed = ranked.biosFailed;
    poolCapped = candidateSearchCapped;
  }

  if (poolResult?.ok && background) {
    const ranked = await rankCards(supabase, poolResult.data.items, background, matchOptions);
    recommendations = recommendFounders(ranked.ranked, 12);
    recommendCards = new Map(poolResult.data.items.map((card) => [cardKey(card), card]));
    recommendMates = poolResult.data.teammates;
    biosFailed = biosFailed || ranked.biosFailed;
    poolCapped = candidateSearchCapped;
  }

  const candidateFounderIds = result.ok ? [...new Set(result.data.items.map((card) => card.founder_id))] : [];
  const savedFounderIds = new Set<string>();
  if (userId && candidateFounderIds.length) {
    const { data: savedRows } = await supabase.from("saved_directory_founders").select("founder_id").eq("user_id", userId).in("founder_id", candidateFounderIds);
    for (const row of savedRows ?? []) if (typeof row.founder_id === "string") savedFounderIds.add(row.founder_id);
  }

  const profileBanner = <ProfileBanner params={params} profileOk={profileResult.ok} profileMessage={profileResult.ok ? "" : profileResult.message} readiness={readiness} wantRelevance={wantRelevance} canRank={canRank} />;

  if (!result.ok) {
    return (
      <>
        {profileBanner}
        <ResultsError reason={result.reason} params={params} />
      </>
    );
  }

  if (!browseMode) {
    return (
      <>
        {profileBanner}
        {recommendations.length > 0 ? (
          <section className="rf-disc__reco" aria-labelledby="rf-disc-reco-title">
            <p className="rf-disc__eyebrow">Recommended for you</p>
            <h2 id="rf-disc-reco-title" className="rf-disc__section-title">Founders whose public records overlap your profile</h2>
            <p className="rf-disc__match-note">
              Recommendations use saved profile details and public directory records. Open “Why this match” to review the evidence.
              {poolCapped && <> Some keyword searches reached their result limit, so additional matches may be available.</>}
              {biosFailed && <> Biographies could not be loaded, so education was left out of these scores.</>}
            </p>
            <ul className="rf-disc__grid">
              {recommendations.map((match) => {
                const card = recommendCards.get(`${match.founderId}:${match.startupId}`);
                if (!card) return null;
                return <li key={matchKey(match)} className="rf-disc__grid-item"><FounderCard card={card} teammates={recommendMates[card.startup_id] ?? []} params={params} match={match} saved={savedFounderIds.has(card.founder_id)} /></li>;
              })}
            </ul>
          </section>
        ) : (
          <ProfileMatchNote title={canRank ? "No strong matches found yet" : "Add profile details to get recommendations"}>
            <p>
              {canRank
                ? "The public records searched did not contain enough specific overlap for a strong recommendation. Add more profile detail or broaden your search."
                : "Add skills, interests, education, projects or experience to help us find evidence-based matches."}
            </p>
            {poolCapped && <p>Some profile keyword searches reached their result limit, so more candidates may be available.</p>}
            {!canRank && <Link href="/profile" className="rf-disc__inline-link">Update your profile</Link>}
          </ProfileMatchNote>
        )}
        <div className="rf-disc__browse-cta">
          {canRank && <Link href={discoverHref(params, { mode: "browse", sort: "relevance", page: 1 })} className="rf-disc__inline-link">View all matches by relevance</Link>}{" "}
          <Link href={discoverHref(params, { mode: "browse", page: 1 })} className="rf-btn rf-btn--primary rf-btn--md">
            Browse and search the full directory <span aria-hidden="true">→</span>
          </Link>
        </div>
      </>
    );
  }

  const active = hasActiveFilters(params);
  let items = result.data.items;
  let total = result.data.total;
  const teammates = result.data.teammates;
  const teammatesLoaded = result.data.teammatesLoaded;

  if (ranking) {
    const ordered = [...items].sort((a, b) => {
      const left = listMatches.get(cardKey(a));
      const right = listMatches.get(cardKey(b));
      const scoreA = left?.score ?? -1;
      const scoreB = right?.score ?? -1;
      if (scoreA !== scoreB) return scoreB - scoreA;
      return a.full_name.localeCompare(b.full_name, "en") || a.startup_name.localeCompare(b.startup_name, "en");
    });
    total = ordered.length;
    const start = (params.page - 1) * DISCOVER_PAGE_SIZE;
    items = ordered.slice(start, start + DISCOVER_PAGE_SIZE);
  }

  if (items.length === 0) {
    if (total !== null && total > 0) {
      return (
        <>
          {profileBanner}
          <StateMessage title="That page doesn’t exist">
            <p>
              Only {total} {total === 1 ? "founder matches" : "founders match"} here, so there is no page {params.page}.
            </p>
            <p>
              <Link href={discoverHref(params, { page: 1 })} className="rf-disc__inline-link">
                Back to the first page
              </Link>
            </p>
          </StateMessage>
        </>
      );
    }
    if (active) {
      return (
        <>
          {profileBanner}
          <StateMessage title="No founders match your search">
            <p>
              {params.q ? <>Nothing in the directory matches “{params.q}” together with the filters you chose.</> : <>Nothing in the directory matches the filters you chose.</>}{" "}
              Try a shorter keyword, a different spelling, or remove a filter.
            </p>
            <p>
              <Link href={DISCOVER_PATH} className="rf-disc__inline-link">
                Clear all filters
              </Link>
            </p>
          </StateMessage>
        </>
      );
    }
    return (
      <>
        {profileBanner}
        <StateMessage title="No founders in the directory yet">
          <p>The directory is empty right now. Founders appear here once they have been added together with a public source.</p>
        </StateMessage>
      </>
    );
  }

  const shown = pageWindow(params.page, total);
  const totalPages = shown.totalPages ?? 1;
  const count = total ?? items.length;

  return (
    <>
      {profileBanner}
      <div className="rf-disc__results">
        <p className="rf-disc__count" role="status">
          {total !== null && shown.from > 0 ? (
            <>
              Showing {shown.from}–{shown.to} of {count} {count === 1 ? "founder" : "founders"}
            </>
          ) : (
            <>
              Showing {items.length} {items.length === 1 ? "founder" : "founders"}
            </>
          )}
          {params.q && <> for “{params.q}”</>}
          {ranking && <> sorted by relevance</>}
        </p>
        {ranking && poolCapped && (
          <p className="rf-disc__note" role="status">
            The candidate safety limit of {MAX_MATCH_CANDIDATES.toLocaleString()} records was reached. Additional matches may exist; narrow your profile keywords or use search and filters.
          </p>
        )}
        {ranking && biosFailed && (
          <p className="rf-disc__note" role="status">
            Biographies could not be loaded, so education and past companies were left out of the scores.
          </p>
        )}

        <ul className="rf-disc__grid">
          {items.map((card) => (
            <li key={cardKey(card)} className="rf-disc__grid-item">
              <FounderCard
                card={card}
                teammates={teammates[card.startup_id] ?? []}
                params={params}
                match={ranking ? listMatches.get(cardKey(card)) ?? null : null}
                saved={savedFounderIds.has(card.founder_id)}
              />
            </li>
          ))}
        </ul>

        {!teammatesLoaded && (
          <p className="rf-disc__note" role="status">
            Co-founder details couldn’t be loaded for this page. Open a profile to see them.
          </p>
        )}

        <Pagination params={params} page={params.page} totalPages={totalPages} />
      </div>
    </>
  );
}

function ProfileBanner({
  params,
  profileOk,
  profileMessage,
  readiness,
  wantRelevance,
  canRank,
}: {
  params: DiscoverParams;
  profileOk: boolean;
  profileMessage: string;
  readiness: ReturnType<typeof profileReadiness> | null;
  wantRelevance: boolean;
  canRank: boolean;
}) {
  if (!profileOk) {
    return (
      <ProfileMatchNote tone="error" title="Recommendations need your profile">
        <p>{profileMessage}</p>
        {wantRelevance && <p>Results stay in directory order until your profile can be read.</p>}
      </ProfileMatchNote>
    );
  }
  if (!canRank && readiness) {
    return (
      <ProfileMatchNote title="Add a bit more profile detail to see matches">
        <p>
          Matching uses only what you have saved: education, skills, interests, projects, work experience, and a location
          preference when you have one. Right now there isn’t enough of that to compare, so no scores are shown.
        </p>
        {readiness.missing.length > 0 && <p>Still empty: {readiness.missing.join(", ")}.</p>}
        <p>
          <Link href="/profile" className="rf-disc__inline-link">
            Update your profile
          </Link>
        </p>
        {wantRelevance && <p>Directory order is unchanged until there is something to rank against.</p>}
      </ProfileMatchNote>
    );
  }
  if (wantRelevance && canRank && params.page > 1) return null;
  return null;
}
