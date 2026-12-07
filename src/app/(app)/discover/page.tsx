import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { connection } from "next/server";
import { AUTH_ROUTES } from "@/components/auth/auth-routes";
import { DiscoverFilters } from "@/components/founders/DiscoverFilters";
import { DiscoverResults } from "@/components/founders/DiscoverResults";
import { DiscoverSkeleton, ResultsSkeleton } from "@/components/founders/DiscoverSkeleton";
import { discoverQueryString, parseDiscoverParams, type RawSearchParams } from "@/components/founders/discover-params.mjs";
import "@/components/founders/discover.css";
import { getDirectoryFilterOptions } from "@/lib/directory/read";
import { createClient } from "@/lib/supabase/server";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Discover Founders — ReachForge",
  robots: { index: false, follow: false },
};

/**
 * Reads the query string and the session, so it runs at request time inside Suspense (the app uses
 * cacheComponents). The (app) layout already turns signed-out visitors away; this is the second line of
 * defence, like the dashboard. Every directory read runs as the signed-in person (anon key + their session),
 * so Row Level Security applies; nothing here can write or uses a service-role key.
 */
async function DiscoverContent({ searchParams }: { searchParams: Promise<RawSearchParams> }) {
  // Supabase token verification reads the current clock. Keep that request-time work out of prerendering.
  await connection();
  const params = parseDiscoverParams(await searchParams);

  const supabase = await createClient();
  // getClaims() verifies the token's signature; it does not just trust the cookie.
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims?.sub) redirect(AUTH_ROUTES.login);

  // Filter lists are best effort: if they fail the search box still works and the form says so.
  const optionsResult = await getDirectoryFilterOptions();
  const options = optionsResult.ok ? optionsResult.data : null;

  return (
    <div className="rf-disc">
      <header className="rf-disc__head">
        <div>
          <p className="rf-disc__eyebrow">Workspace · Discovery</p>
          <h1 className="rf-disc__title">Discover Founders</h1>
          <p className="rf-disc__lede">
            Browse Indian startup founders from a curated directory. Every profile shows where it was read from and
            whether it has been verified. Search by founder, startup or keyword, narrow by industry, place and stage,
            or sort by how the directory text overlaps your saved profile.
          </p>
        </div>
      </header>

      <nav className="rf-disc__mode" aria-label="Founder discovery mode">
        {params.mode === "browse" ? (
          <>
            <span aria-current="page">Search and browse</span>
            <Link href="/discover">Recommended for you</Link>
          </>
        ) : (
          <>
            <span aria-current="page">Recommended for you</span>
            <Link href="/discover?mode=browse">Search and browse</Link>
          </>
        )}
      </nav>

      <DiscoverFilters params={params} options={options} />

      {/* Keyed by the search so a new search shows the skeleton instead of the previous results. */}
      <Suspense key={discoverQueryString(params)} fallback={<ResultsSkeleton />}>
        <DiscoverResults params={params} />
      </Suspense>
    </div>
  );
}

export default function DiscoverPage({ searchParams }: { searchParams: Promise<RawSearchParams> }) {
  return (
    <Suspense fallback={<DiscoverSkeleton />}>
      <DiscoverContent searchParams={searchParams} />
    </Suspense>
  );
}
