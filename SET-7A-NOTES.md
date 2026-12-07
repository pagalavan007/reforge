# Set 7A: curated startup and founder directory

Set 7A adds a shared, read-only reference dataset of Indian startups and their founders, plus typed read helpers and a controlled server-side writer. Nothing in the app UI reads it until Set 7B (`/discover`).

## Schema

All three tables use a `directory_` prefix on purpose. The dashboard already expects a **per-user** `public.founders` table (it filters on `user_id`), and this dataset is shared reference data that must not take that name.

| Table | Purpose |
| --- | --- |
| `directory_startups` | One row per startup: name, description, website, LinkedIn company page, industry, sub-industry, city, state, founded year, stage, notes. |
| `directory_founders` | One row per person: name, bio, LinkedIn profile, other public profile links, location. A person can found several startups. |
| `directory_startup_founders` | Many-to-many link with the person's **role at that startup**, so a startup can have several founders and a founder several startups. Primary key `(startup_id, founder_id)`. |

Shared columns on every table:

- `source_urls text[]`: the pages the record was read from.
- `field_sources jsonb`: per-field evidence, `{ "city": ["https://…"] }` (startups and founders). A field with no entry has no recorded source.
- `verification_status`: `unverified` (default), `verified`, or `needs_review`.
- `last_verified_at`: when the record was last checked.

Data-quality rules enforced by CHECK constraints (and mirrored in `directory-core.mjs` so problems surface before a round trip):

- `verified` is only allowed together with a `last_verified_at` and at least one source URL.
- URLs must be `http(s)` without whitespace. Startup LinkedIn must be a company page; founder LinkedIn must be a `/in/` profile.
- Closed list for `stage`; `country` is always `India` for startups; `founded_year` between 1900 and 2100.
- Free-text fields (`description`, `notes`, `bio`) are refused if they contain something shaped like an email address.
- There is **no email, phone, or contact column anywhere**. Guessed or inferred addresses must never be stored in this dataset.
- A missing fact is `NULL`, never a guess. `notes` explains why a gap exists.

Duplicate guards (unique indexes on generated keys): slug; website domain (ignoring `www.`); normalised name plus city; LinkedIn profile path (ignoring host variants, query, and trailing slash). Founder names are intentionally **not** unique.

Search and filter indexes: GIN full-text on each `search_vector` (generated, weighted name → location/industry → description/bio), plus btree on industry, location, stage, verification status, and founded year.

Row Level Security: enabled on all three tables with a single `SELECT` policy `to authenticated`. There is no insert/update/delete policy and no policy for `anon`. Table privileges are revoked from `anon` and `authenticated` and `SELECT` is granted back to `authenticated` only. The `service_role` has full access and bypasses RLS.

## Migrations

Apply in order (Supabase SQL Editor, or `supabase db push`). None contains secrets, and all are safe to re-run.

1. `20261207140000_directory_startups_and_founders.sql`: helper functions, the three tables, constraints, indexes, triggers, RLS, and grants.
2. `20261207150000_seed_indian_startups.sql`: the initial verified seed (3 startups, 6 founders, 6 links). Upserts keyed on slug; an update never replaces a value with an empty one.
3. `20261207160000_correct_meesho_website_source.sql`: re-sources Meesho's website to an official filing (see below). Applied as a **new** migration because migration 2 may already be applied; applied migrations are never edited.

## Seed sources

Each fact was read on 2026-12-07 from the official page named in its `source_urls` / `field_sources`. Pages were opened individually; nothing was crawled or collected in bulk.

- **Razorpay:** `https://razorpay.com/about/` and `https://razorpay.com/newsroom/leadership-team/`. `founded_year` and `stage` are left `NULL`: public sources disagree on the year (2013, 2014, 2015 all appear) and the official pages checked give neither.
- **Zerodha:** `https://zerodha.com/about`. Operations began 15 August 2010. Stage `Bootstrapped` reflects the About page's statement that the founder bootstrapped it at the start, not a current funding claim.
- **Meesho:** `https://www.meesho.io/life` (leadership and founding year) and the YC company profile (city only). State is inferred from the city and `notes` says so. Stage is `NULL`.
- **Meesho website (migration 3):** Meesho Limited's own filing to the National Stock Exchange of India, dated 10 February 2026 and signed by its Company Secretary, prints `W: www.meesho.com` on its letterhead, and its IPO investor notice names the same site. The stored value `https://www.meesho.com` was already correct; the weak part was that its only evidence was a YC jobs page. The migration restates the same value, adds the filing to `source_urls`, points `field_sources.website_url` at it, and appends one sentence to `notes`. No other column or record changes, and `last_verified_at` is untouched.
  `https://nsearchives.nseindia.com/corporate/MEESHO_10022026142953_MLInvestormeet10022026.pdf`
- **Founder background:** from the same official pages. `https://yourstory.com/2017/08/razorpay-digital-payments-platform` is a secondary source used only for the Razorpay founders' prior employers, and is listed in their `source_urls`.
- Roles on the link rows are worded exactly as the official page words them.
- Founder LinkedIn URLs are present only for Vidit Aatrey and Sanjeev Barnwal, where the official page links them. Others are `NULL`.

## Verification

- `npm run test:directory` runs `tests/directory-core.test.mjs` with Node's built-in runner against an in-memory fake client. It covers key normalisation, error classification, input validation, safe merge rules (never blank a value, never downgrade `verified`, date only moves forward), duplicate detection, safe writes, and the secret-handling checks described below. The fake client does **not** enforce unique indexes or CHECK constraints; those are covered by the SQL script.
- `supabase/tests/directory_verify.sql` runs against a real database after the migrations:
  ```
  psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/directory_verify.sql
  ```
  It runs in one transaction that is rolled back, so it changes nothing, prints a `PASS` notice per check, and raises on the first failure. It checks constraints, duplicate prevention, relationships and cascades, search and indexes, RLS and privileges per role, and that Meesho's website is sourced from the filing. The SQL Editor does not understand the `\set` and `\echo` meta-commands; delete those lines there.
- The seed is identified by **slug** (and startup/founder slug pairs for links), not by total table counts, so the script keeps passing as the directory grows.
- Live migration application and the SQL script must be run against your own Supabase project; the Node tests do not touch a database.

## `SUPABASE_SERVICE_ROLE_KEY` is server-only

`src/lib/directory/admin.ts` is the only code that writes to the directory at runtime. It creates a Supabase client with the service-role key, which bypasses Row Level Security, so:

- The key lives only in a server environment variable named `SUPABASE_SERVICE_ROLE_KEY`. It is **never** prefixed `NEXT_PUBLIC_`, because Next.js inlines `NEXT_PUBLIC_*` values into browser code.
- Nothing else reads or logs it, and no Client Component (`"use client"`) may import `admin.ts` or a file a Client Component imports.
- `admin.ts` throws if it is ever run in a browser, and throws with a clear message if the URL or key is missing.
- Call it only from a server-only process: a script, a Route Handler behind its own admin check, or a Server Action that verifies the caller first.
- Ordinary signed-in users have no write access to these tables, so this module is the only runtime path that changes the dataset.

`tests/directory-core.test.mjs` scans `src/` and fails if any of these rules breaks: the service-role key referenced outside `admin.ts`, a secret or service key with a `NEXT_PUBLIC_` prefix, a Client Component importing the admin helper, or a Supabase secret-key or JWT literal in source.

All reads (`src/lib/directory/read.ts`) use the normal server client, which runs as the signed-in person with the public anon/publishable key, so RLS decides what comes back. Signed-out visitors get a `session` failure.

## Later application schema migrations

The original directory migrations above remain the source of the shared startup/founder schema. Later features add separate user-owned records and do not turn the shared directory into a contact database:

- `20261207180000_email_studio_drafts.sql`: user-owned Email Studio drafts.
- `20261207190000_email_review_workflow.sql`: review timestamps, source evidence, and database-guarded draft approval transitions.
- `20261207200000_outreach_tracker.sql`: private tracker records/activities linked to approved drafts, with RLS and status-history triggers.

See [DATA-METHODOLOGY.md](DATA-METHODOLOGY.md) for the current source coverage and cost limitations.
