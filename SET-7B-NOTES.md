# Set 7B: founder discovery

Set 7B turns `/discover` from a placeholder into a working, read-only founder browser over the Set 7A directory. It adds **no table and no data**. It does not rank or match (that is Set 7C) and it does not find or generate email addresses.

## What a person can do

- **Search** by founder name, startup name, role or keyword (industry, location, description). Words are AND-ed and match as prefixes, so `razor` finds Razorpay and `nikhil zerodha` finds one person.
- **Filter** by industry, state, city and startup stage. Filters describe the *startup*, combine with the search using AND, and only offer values that can return results.
- **Read cards**: founder name and role at that startup, startup name and short description, industry, location, stage and founding year when known, a public LinkedIn link when one is on record, a verification badge, and a "Sources & verification" section.
- **See co-founders**: a startup with several founders appears as several cards, each naming the others; a founder linked to two startups appears on two cards, each with that startup's role.
- **Open a profile** at `/discover/<slug>`: bio, location, public profiles, every startup the person is linked to, co-founders, and the per-field sources. "Back to search results" restores the exact search, filters and page, because they live in the URL.
- **Page through results**: 12 cards per page with Previous / Next and a "Showing 13–24 of 30 founders" count.

Missing optional fields are never filled in: they read "Role not listed", "No description on record", "No public profile link on record", and so on.

## Migration

`supabase/migrations/20261207170000_directory_founder_discovery.sql` (apply after the three 7A migrations; safe to re-run):

| Object | Purpose |
| --- | --- |
| `public.directory_founder_cards` (view) | One row per founder-at-a-startup, joined across the three existing tables. PostgREST cannot express "founder name OR startup name OR industry" across joined tables in one request, so the join lives here. |
| `public.directory_discovery_filter_options()` (function) | Distinct industry, state, city and stage values among startups that have at least one founder. |

Security of the new objects: the view is `security_invoker = true`, so the **caller's** privileges and the existing Row Level Security on the base tables decide what is visible; the view adds no access of its own. `SELECT` and `EXECUTE` are granted to `authenticated` (and `service_role`) only; `anon` gets nothing. The view has no email, phone or contact column, and the founder `bio` is searchable but not returned (the profile page reads it through `getDirectoryFounder`).

## Files

New:

- `src/app/(app)/discover/[slug]/page.tsx`: founder profile.
- `src/app/(app)/discover/error.tsx`: route error boundary (sidebar stays in place).
- `src/components/founders/discover.css`: styles, scoped to `.rf-disc`, using the existing palette and container queries.
- `tests/discover.test.mjs`, `supabase/tests/discovery_verify.sql`, this file.

Changed:

- `src/app/(app)/discover/page.tsx`: the placeholder is replaced by the real page.
- `package.json`: adds `test:discover`.

Already present from earlier work on this set and kept as they were: the migration above, `listFounderCards` / `listDiscoveryFilterOptions` in `directory-core.mjs`, `searchDirectoryFounderCards` / `getDirectoryFilterOptions` in `read.ts`, the types in `types/directory.ts`, and the components in `src/components/founders/`.

## How it works

- **URL is the state**: `?q=&industry=&state=&city=&stage=&page=`. The filter form is a plain GET form, so it works without client JavaScript and every view can be bookmarked. Everything read from the URL is trimmed, length-capped, stripped of control characters, and an unknown stage or malformed page falls back to "no filter" / page 1.
- **Efficient queries**: one page query (exact count, explicit column list, no `search_vector`) plus one bounded teammates query for the startups on that page: never one query per card. Ordering is alphabetical (founder, then startup, then ids as tie-breakers so pages never overlap). This is a directory listing, **not a ranking**.
- **States**: loading (page and results skeletons), empty directory, no match (explains why and offers "Clear all filters"), a page number past the end, session expired, migrations not applied, and a generic error. Raw database errors are never shown. A failed filter-options or co-founder lookup degrades with a note instead of failing the page.
- **Safe output**: every external link must be plain `http(s)` without credentials, opens with `rel="noopener noreferrer nofollow"`, and is never built from unchecked text. Search input only contributes letters and digits to the tsquery, so no operator can be injected, and `LIKE` wildcards in filters are escaped.

## Access control

- `/discover` and `/discover/<slug>` live under the `(app)` layout, which sends signed-out visitors to `/login`. Both pages also re-verify the session with `getClaims()` (signature-checked) and redirect, like the dashboard.
- All reads run as the signed-in person with the public anon/publishable key. Nothing in discovery imports `src/lib/directory/admin.ts`, uses `SUPABASE_SERVICE_ROLE_KEY`, or writes. `tests/discover.test.mjs` fails if that changes.

## Verification

Run these locally:

```
npm run test:directory
npm run test:discover
npm run lint
npm run build
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/directory_verify.sql
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/discovery_verify.sql
```

- `tests/discover.test.mjs` runs against an in-memory stand-in for the view and covers search building and injection safety, search and every filter alone and combined, empty results, pagination windows and clamping, multi-founder startups, a founder at two startups, missing optional fields, error classification, URL parsing and links, display helpers, and source-level checks (no admin helper, no writes, session re-check, no contact columns, no new table). It cannot prove Postgres full-text behaviour or RLS.
- `supabase/tests/discovery_verify.sql` covers those against a real database inside a rolled-back transaction: view options and grants, `anon` denied, no writes through the view, seeded relationships by slug, prefix and role search, AND-combination with filters, a founder at two startups, a startup with no founder, an all-NULL card, filter options, and that dropping the base-table policy empties the view.
- Not covered by any automated test: the rendered UI in a browser and the signed-out redirect. Check those by hand (below).

Manual checks: open `/discover` signed out (expect `/login`); signed in, search `razor`, `vidit`, `payments`; set each filter; combine search with a filter that excludes it (expect the empty state); open a profile and use "Back to search results"; open `/discover/not-a-person` (expect "We couldn't find that founder"); load a narrow window and the collapsed sidebar.

## Known limits

- Search ranking is deliberately absent; results are alphabetical.
- The view's `search_vector` is computed per query (it cannot use the base tables' GIN indexes). That is fine for a curated directory of thousands of rows; revisit with a materialised column if it grows by orders of magnitude.
- Pagination is page-based (Previous / Next), not infinite scroll.
- The directory currently holds the 7A seed (3 startups, 6 founders). Growing it is a data task for the admin helper, not part of this set.
- Set 7C (matching and ranking) and any email discovery or generation are not started.
