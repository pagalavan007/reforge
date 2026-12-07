# ReachForge — Project Audit & Handoff Document

**Audit Date:** 2026-12-07  
**Scope:** Static inspection of source code, SQL migrations, local seed files, environment variable names, and documentation.  
**Remote Database / Runtime State:** **UNKNOWN** (per audit rules, no connection was made to Supabase and no test/build suite was executed).

---

## 1. Project Overview

ReachForge is a cold-email outreach preparation and tracking platform helping Indian students and early-career builders discover relevant Indian startup founders, verify public contact paths, draft evidence-backed outreach, and track manual outreach states.

**Implemented Stack (`package.json`):**
- **Framework:** Next.js `16.5.0` (App Router, Cache Components, `src/proxy.ts`), React `19.3.1`, TypeScript `^5`
- **Styling:** Custom CSS modules/stylesheets (`landing.css`, `auth.css`, `onboarding.css`, `app-shell.css`, `dashboard.css`, `discover.css`, `email-studio.css`, `outreach-tracker.css`, `settings.css`) alongside Tailwind CSS `4.3.3`
- **Backend / Data:** Supabase (`@supabase/supabase-js` `^2.120.0`, `@supabase/ssr` `^0.12.7`) — Auth, Postgres with Row Level Security (RLS), and private Storage (`resumes` bucket)
- **Local Document Processing:** `pdfjs-dist` `^6.5.438` (`public/pdf.worker.min.mjs`) and `mammoth` `^1.13.1`
- **Email Generation:** Local deterministic template engine (`EMAIL_GENERATION_PROVIDER=local`); no external LLM/AI SDK or paid API is active
- **Testing / Lint:** Node built-in test runner (`tests/*.test.mjs`), SQL verification scripts (`supabase/tests/*.sql`), ESLint `^10`

**Implemented Environment Variable Names (Values Never Inspected/Disclosed):**
- `.env.local` defines: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
- `.env.example` & codebase additionally reference: `EMAIL_GENERATION_PROVIDER` (defaults to `local`), `SUPABASE_SERVICE_ROLE_KEY` (server-only in `src/lib/directory/admin.ts`), and `OPENAI_API_KEY` (only in a negative availability check in `src/lib/email-generation/generator.mjs`)

---

## 2. Existing Architecture

- **Routing & Access Control:**
  - `src/proxy.ts` delegates to `updateSession` (`src/lib/supabase/proxy.ts`), which refreshes Supabase sessions via `supabase.auth.getClaims()` and protects `/onboarding`, `/dashboard`, `/discover`, `/email-studio`, `/outreach`, `/profile`, `/resume`, and `/settings`.
  - Authenticated workspace routes live under `src/app/(app)/layout.tsx`, which re-verifies claims via `getClaims()` and renders `AppShell` (`src/components/app-shell/AppShell.tsx`). Individual server pages and actions also re-verify `getClaims()`.
  - Public/auth routes: `/`, `/login`, `/signup`, `/forgot-password`, `/reset-password`, `/auth/confirm`, `/auth/recovery`, `/design-preview`.
- **Supabase Clients:**
  - Browser: `src/lib/supabase/client.ts` (publishable key).
  - Server (request-scoped cookies): `src/lib/supabase/server.ts` (publishable key + user session; subject to RLS).
  - Admin (server-only): `src/lib/directory/admin.ts` (`SUPABASE_SERVICE_ROLE_KEY`; throws in browser; currently not called by UI routes).
- **Data Flow Boundaries:**
  - **Onboarding / Profile / Resume:** Browser extracts PDF/DOCX text locally (`resume-extractor.mjs`); user explicitly approves suggestions (`ResumeSuggestionsReview.tsx`); `profile-storage.ts` saves to `public.profiles` and private `resumes/<userId>/resume.<pdf|docx>`.
  - **Directory & Matching:** `src/lib/directory/read.ts` reads `directory_founder_cards`, `directory_startups`, `directory_founders`, and `directory_startup_founders` via authenticated RLS. `src/lib/matching/founder-match.mjs` scores overlaps deterministically in server rendering.
  - **Email Discovery:** `POST /api/founder-email-discovery` invokes `src/lib/founder-email-discovery/service.mjs` (Node `https` + `dns`), storing runs in `founder_email_discovery_runs` and contacts in `founder_email_contacts`.
  - **Email Studio & Outreach:** `/email-studio` generates local suggestions via `POST /api/email-studio/generate`, manages drafts via Server Actions (`src/app/(app)/email-studio/actions.ts` -> `outreach_emails`), and promotes approved drafts 1:1 into `outreach_records` / `outreach_activities` (`src/app/(app)/outreach/actions.ts`).
  - **No Email Sending:** No Gmail, SMTP, or transactional cold-email sending exists.

---

## 3. Feature-Status Table

| Feature | Status | Evidence/files | Missing work |
|---|---|---|---|
| Authentication | COMPLETE | `src/components/auth/*`, `src/app/auth/confirm/route.ts`, `src/app/auth/recovery/route.ts`, `src/lib/supabase/proxy.ts`, `src/app/(app)/layout.tsx` | `LoginForm.tsx` redirects to `/dashboard` without checking `onboarding_completed` to auto-route unfinished users to `/onboarding`. |
| Onboarding | COMPLETE | `src/app/onboarding/page.tsx`, `src/components/onboarding/OnboardingFlow.tsx`, `ResumeStep.tsx`, `ProfileStep.tsx`, `PreferencesStep.tsx`, `ReviewStep.tsx` | UX edge case: when resume extraction fails, clicking `Continue` silently no-ops instead of showing disabled state; user must click `Continue without suggestions`. |
| User profile | COMPLETE | `src/components/onboarding/profile-storage.ts`, `src/app/(app)/profile/page.tsx`, `src/components/profile/ProfileManagementPage.tsx`, migrations `120000`, `130000` | No `preferred_locations` column on `profiles`, so the matcher's location factor (`weight: 10`) cannot score saved user preferences. |
| Resume upload | COMPLETE | `src/components/onboarding/validation.ts` (`inspectResume`), `profile-storage.ts`, `src/app/(app)/resume/page.tsx`, `resumes` private bucket (`120000`) | None in code; remote bucket/policy application is UNKNOWN. |
| Resume extraction | COMPLETE | `src/components/onboarding/resume-extractor.mjs`, `resume-parser.mjs`, `ResumeSuggestionsReview.tsx`, `suggestion-approval.mjs`, `scripts/prepare-pdf-worker.mjs` | Heuristic/non-OCR by design; `suggestion-approval.mjs` silently drops list approvals if merged count exceeds max (`20` skills / `10` items). |
| Founder database | PARTIAL | Migrations `140000`, `150000`, `160000`, `220000`, `230000`, `231000`; `data/directory/iitm-incubation-portfolio.json`; `src/lib/directory/*` | 97/103 startups are historical IITM Chennai entries lacking `city`, `state`, `stage`, `founded_year`, and founder `bio`s; `saved_directory_founders` (`231000`) has no UI/queries (`BACKEND ONLY`). |
| Founder recommendations | PARTIAL | `src/lib/matching/founder-match.mjs`, `src/lib/matching/founder-bios.mjs`, `src/components/founders/DiscoverResults.tsx` | Pre-filters using up to 8 profile terms (`MATCH_PAGE_SIZE = 100` each), risking missed matches; caps default view at 3 founders; location unscored; sparse IITM metadata limits matches. |
| Founder search | PARTIAL | `20261207170000_directory_founder_discovery.sql`, `directory-core.mjs` (`listFounderCards`), `DiscoverFilters.tsx`, `Pagination.tsx` | Alphabetical search hits full DB, but `sort=relevance` only ranks keyword-fetched pool (`<= 8 × 100` rows) in memory; no saved/bookmark filter. |
| Matching explanations | COMPLETE | `src/components/founders/MatchDetails.tsx`, `src/lib/matching/founder-match.mjs` | Dependent on verified fields/bios; sparse on IITM entries lacking bios. |
| Founder email discovery | PARTIAL | `FounderEmailDiscovery.tsx`, `src/app/api/founder-email-discovery/route.ts`, `src/lib/founder-email-discovery/*`, migration `210000` | **Bug:** `service.mjs:162` passes `site.hostname` (with `www.`) to `getOfficialPage`, failing `www.` domains (`off_domain_redirect`). Scans only 1 verified startup and 4 fixed paths. |
| Email verification | PARTIAL | `engine.mjs` (`classifyMailDomain`), `service.mjs` (`resolveMxWithTimeout`) | Performs domain-level MX DNS lookup (`DOMAIN_VALID` vs `UNVERIFIED`) without misclaiming mailbox existence; no SMTP/deliverability check (intentional). |
| AI email generation | PARTIAL | `src/app/api/email-studio/generate/route.ts`, `src/lib/email-generation/generator.mjs` | Uses deterministic local templates only (`EMAIL_GENERATION_PROVIDER=local`); no active LLM provider adapter (`openai` returns `provider_unavailable`). |
| Proactive AI suggestions | NOT IMPLEMENTED | `src/components/email-studio/EmailStudio.tsx` (`valuesFor`, `writingToolsOpen = false`) | Selecting a founder or opening `/email-studio?founder=...` leaves subject/body blank and writing tools collapsed until manually triggered. |
| Email editing | COMPLETE | `EmailStudio.tsx` (edit/preview toggle, word count, `Improve selection`, `Shorten`, `Expand`, `Subject ideas`, `Use this draft`) | No standalone `Change tone` transform action on an existing draft (changing tone only affects next full `Generate draft`); founder `<select>` loads only first 100 cards. |
| Draft persistence | COMPLETE | `outreach_emails` (`180000`), `src/lib/email-drafts/email-drafts.mjs`, `src/app/(app)/email-studio/actions.ts`, `EmailStudio.tsx` | None in code; remote migration status UNKNOWN. |
| Approval workflow | COMPLETE | `20261207190000_email_review_workflow.sql` (`rf_validate_outreach_email_workflow`), `actions.ts`, `EmailStudio.tsx` | None in code; remote migration status UNKNOWN. |
| Outreach tracking | COMPLETE | `20261207200000_outreach_tracker.sql`, `src/app/(app)/outreach/*`, `OutreachTracker.tsx`, `src/lib/outreach-tracker/workflow.mjs` | Manual status tracking only (no email sending/inbox sync). |
| Dashboard statistics | COMPLETE | `src/app/(app)/dashboard/page.tsx`, `src/components/dashboard/*` (`dashboard-queries.mjs`, `OverviewCards.tsx`, `ProfileCompletion.tsx`, `RecentOutreach.tsx`) | Displays `drafted`, `sent`, `replies`, profile completion, and recent 5 records; omits `followUpsDue` metric and saved/discovered founder counts. |
| Documentation | PARTIAL | `README.md`, `DATA-METHODOLOGY.md`, `FOUNDER-EMAIL-DISCOVERY.md`, `SET-3A/5B/5C/7A/7B-NOTES.md` | `DATA-METHODOLOGY.md` contradicts `FOUNDER-EMAIL-DISCOVERY.md` on email discovery; matching methodology undocumented; no combined 1,000-founder cost model; stale counts in notes. |

---

## 4. Founder Database Audit

- **Local Seed Counts (Not Live DB):**
  - `20261207150000_seed_indian_startups.sql`: **3 startups** (Razorpay, Zerodha, Meesho), **6 founders**, **6 links**.
  - `20261207220000_expand_founder_directory.sql`: **3 startups** (PhonePe, Groww, Swiggy), **8 founders**, **8 links**.
  - `20261207230000_iitm_portfolio_expansion.sql` (generated from `data/directory/iitm-incubation-portfolio.json`): **97 startups**, **190 distinct founder slugs**, **204 links**.
  - **Total local seed set (if all applied):** **103 startups**, **204 distinct founders**, **218 startup-founder links**. **Live Supabase row counts: UNKNOWN.**
- **Industry & Geographic Coverage:**
  - Local seeds span ~40 normalized industry labels (Fintech, E-commerce, Consumer Internet, plus 38 IITM categories like HealthTech, Clean Energy, Agritech, EdTech, Mobility, AI, Robotics, Biotechnology, Enterprise SaaS).
  - Geographic coverage is heavily skewed: 5 startups list Bengaluru (4 with Karnataka state), 1 has no city/state (PhonePe), and all **97 IITM portfolio startups have `city = NULL`, `state = NULL`, `stage = NULL`, `founded_year = NULL`**, and their 190 founders have **`bio = NULL`**, `city = NULL`, `state = NULL` (notes cite historical Chennai IITM Incubation Cell pages from 2015–2021).
- **Multi-Founder & Provenance Support:**
  - **Many-to-many:** `directory_startup_founders` (`PK (startup_id, founder_id)`) supports multiple founders per startup and multiple startups per founder (`role` stored per link).
  - **Provenance:** Every table records `source_urls text[]`, `verification_status`, and `last_verified_at`; `directory_startups` and `directory_founders` also store `field_sources jsonb`. DB `CHECK` enforces that `verified` requires `last_verified_at` and >=1 `source_urls` entry.
- **Duplicate Prevention:**
  - Enforced via unique indexes on generated keys (`20261207140000`): `slug`, `website_domain` (strip `www.`), `(name_key, coalesce(lower(city), ''))`, and `linkedin_key`, plus pre-write checks in `directory-core.mjs` (`findStartupDuplicates`, `findFounderDuplicates`).
- **Search, Pagination, Filters, Matching, Explanations:**
  - Standard browse/search (`listFounderCards`) queries the full `directory_founder_cards` Postgres view using `simple` prefix `tsvector`, `ILIKE` filters (`industry`, `state`, `city`) + exact `stage` filter, and `.range()` pagination (**12 cards/page**).
  - Recommendations (`DiscoverResults.tsx`) and `sort=relevance` use actual saved user profile fields (`skills`, `interests`, `domains`, `projects`, `workExperience`, `experience`, `college`, `degree`, `branch`, `goals`, `stages`) via `backgroundFromSaved` and `scoreFounder`. However, candidates are retrieved via up to 8 keyword queries (`limit: 100` each) rather than full-table scoring.
  - Explanations (`MatchDetails.tsx`) are strictly evidence-based, quoting exact matched terms and verified source labels while explicitly listing missing fields as unscored gaps.

---

## 5. Founder Email Discovery Audit

- **Action & UI (`src/components/founders/FounderEmailDiscovery.tsx`):** Embedded on `/discover/[slug]`. Loads saved runs/contacts on mount (`GET /api/founder-email-discovery`) and triggers scans (`POST`) with `"Find email"` / `"Retry discovery"` (`force=true`), copy-to-clipboard, source link, and `"Use in Email Studio"` deep link.
- **Discovery Service (`src/app/api/founder-email-discovery/route.ts`, `src/lib/founder-email-discovery/service.mjs`, `engine.mjs`):**
  - Performs **actual live HTTP/DNS discovery** (not mock UI) against the **first verified startup's** HTTPS website (`slice(0, 1)`), checking `robots.txt` then `/`, `/contact`, `/about`, `/team`.
  - Extracts same-domain emails excluding generic prefixes (`support`, `sales`, `noreply`, etc.), requiring founder name tokens either near the address (`±180` chars) or in the local part. No pattern guessing/inference is implemented.
  - **Confirmed Bug (`service.mjs:162`):** `getOfficialPage(\`${site.origin}${path}\`, site.hostname)` passes `site.hostname` (which keeps `www.`), while `getOfficialPage` line 75 strips `www.` (`target.hostname.replace(/^www\./, "") !== rootDomain`). Any startup URL starting with `https://www.` (e.g., Meesho, PhonePe, Swiggy, Ather Energy) fails every page fetch with `off_domain_redirect`.
- **Persistence & History:** Saves per-user scan runs (`founder_email_discovery_runs`) and deduplicated contacts (`founder_email_contacts`, unique on `(user_id, founder_id, email_normalized)`) with RLS; 24-hour per-user cache (`CACHE_MS`), 30-second rate limit (`RATE_LIMIT_MS`), and partial unique index preventing concurrent `running` scans.
- **Verification & Labels:** `resolveMxWithTimeout` checks DNS MX records (`2s` timeout). Syntax and MX are **not** misrepresented as mailbox existence: status uses `DISCOVERED`, `verificationStatus` is strictly `DOMAIN_VALID` or `UNVERIFIED`, and UI/notes explicitly state MX does not prove mailbox ownership or deliverability.
- **Security Protections:** HTTPS-only, rejects credentials/non-443 ports, `isPublicAddress` + pinned DNS lookup blocking private/reserved IPv4/IPv6 (SSRF protection), max 2 same-domain redirects, 1 MB response cap, 4s timeout, `robots.txt` compliance, `text/html|text/plain` check, and owner-scoped RLS.

---

## 6. Email Studio Audit

Inspected `src/app/(app)/email-studio/page.tsx`, `actions.ts`, `src/app/api/email-studio/generate/route.ts`, `src/components/email-studio/EmailStudio.tsx`, `src/lib/email-generation/generator.mjs`, and `src/lib/email-drafts/email-drafts.mjs`:

- **Supported:**
  - Selecting a founder via dropdown or URL (`?founder=&startup=&email=&returnTo=`). **Limitation:** dropdown only fetches the first `100` cards (`searchDirectoryFounderCards({ limit: 100, offset: 0 })`), though deep-linked founders outside the top 100 resolve via `getDirectoryFounder`.
  - Loading founder/startup context and match overlap reasons, plus prefilling `initialRecipientEmail` only if present in user's `DISCOVERED` contacts.
  - Using actual saved user profile details (`name`, `skills`, `projects`, `workExperience`, `education`, `experience`, `interests`, `goals`) reloaded server-side in `/api/email-studio/generate`.
  - Manual email writing, Edit/Preview toggle, character/word counts, personalization evidence drawer, saving drafts, duplicating, deleting, filtering/searching drafts drawer, and full 3-step approval workflow (`draft` → `ready_for_review` → `approved` with 3-check checklist + `Add to Outreach`).
  - Actions: `Generate draft`, `Subject ideas` (`subject_lines`), `Improve selection` (`improve_selection` regex filler cleanup), `Shorten message` (`shorten`), `Expand message` (`expand`), and `"Use this draft"` (`applyGeneratedMessage`).
- **Missing / Pending:**
  - **Proactive AI suggestions: NOT IMPLEMENTED.** When a founder is selected (via URL or dropdown), `EmailStudio.tsx` initializes empty `subject`/`body` and keeps `writingToolsOpen = false`. No suggestion is generated before the user opens tools and clicks `"Generate draft"`.
  - **True AI / LLM integration:** Only deterministic template generation (`provider: "local"`) is active; no LLM API adapter exists.
  - **Standalone `Change tone` action:** Changing the `Tone` selector clears any visible suggestion and requires clicking `"Generate draft"` (replacing rather than rewriting an existing manual draft).

---

## 7. Database and Migration Audit

All 12 local files in `supabase/migrations/` were inspected. **Remote migration status is UNKNOWN** (no remote DB queries were executed).

| Migration | Status (Remote) | Creates / Changes | Dependent Features |
|---|---|---|---|
| `20261207120000_onboarding_profiles_and_resumes.sql` | UNKNOWN | `public.profiles`, CHECK constraints, triggers, RLS, column grants, `rf_handle_new_user`, private `resumes` bucket & storage RLS | Auth, Onboarding, Profile, Resume Upload, Dashboard |
| `20261207130000_resume_processing_profile_fields.sql` | UNKNOWN | Adds `contact_email`, `phone_number`, `projects`, `work_experience` + constraints/grants on `profiles` | Resume Extraction suggestions, Profile editing, Matcher |
| `20261207140000_directory_startups_and_founders.sql` | UNKNOWN | `directory_startups`, `directory_founders`, `directory_startup_founders`, generated keys/GIN indexes, `SELECT`-only authenticated RLS | Founder Directory, Discover, Email Studio, Outreach |
| `20261207150000_seed_indian_startups.sql` | UNKNOWN | Seeds Razorpay, Zerodha, Meesho (3 startups, 6 founders, 6 links) | Founder Directory, Discover |
| `20261207160000_correct_meesho_website_source.sql` | UNKNOWN | Updates Meesho `website_url` provenance to NSE filing | Founder Directory provenance |
| `20261207170000_directory_founder_discovery.sql` | UNKNOWN | `directory_founder_cards` view (`security_invoker = true`), `directory_discovery_filter_options()` RPC | `/discover`, `/email-studio` founder dropdown |
| **`20261207180000_email_studio_drafts.sql`** | UNKNOWN | `public.outreach_emails` table (`draft`, `ready_for_review`, `approved`), length checks, user index, owner RLS & grants | Email Studio draft persistence |
| **`20261207190000_email_review_workflow.sql`** | UNKNOWN | Adds `ready_for_review_at`, `approved_at`, `personalization_evidence`, `review_checklist` to `outreach_emails` + trigger `rf_validate_outreach_email_workflow` enforcing transitions, required fields, checklist, and approved-edit lock | Email Studio review & approval workflow |
| **`20261207200000_outreach_tracker.sql`** | UNKNOWN | `public.outreach_records` (unique `draft_id`, `draft`/`approved`/`sent`/`replied`/`follow_up`/`closed`) & `public.outreach_activities`, owner RLS, and 3 triggers (approved-draft import/snapshot, transition timestamps, activity log) | Outreach Tracker (`/outreach`), Dashboard stats & recent activity |
| **`20261207210000_founder_email_discovery.sql`** | UNKNOWN | `public.founder_email_discovery_runs` (unique partial `running` index) & `public.founder_email_contacts` (unique normalized email per user+founder), owner RLS & checks | Founder Email Discovery (`/discover/[slug]`, `/api/founder-email-discovery`), Email Studio email prefill |
| **`20261207220000_expand_founder_directory.sql`** | UNKNOWN | Seeds PhonePe, Groww, Swiggy (3 startups, 8 founders, 8 links) | Founder Directory, Discover |
| `20261207230000_iitm_portfolio_expansion.sql` | UNKNOWN | Seeds 97 IITM startups, 190 founders, 204 links | Founder Directory, Discover |
| `20261207231000_saved_directory_founders.sql` | UNKNOWN | `public.saved_directory_founders` `(user_id, founder_id)` with owner RLS | **None yet** (not queried anywhere in `src/`) |

*(Total migration files: 13 files from `120000` through `231000`.)*

---

## 8. Completed Work

- Email-confirmed Auth, login, signup, password recovery, and `proxy.ts` + `(app)/layout.tsx` `getClaims()` session protection.
- 4-step Onboarding (`/onboarding`) and post-onboarding management (`/profile`, `/resume`, `/settings`) with private `resumes` storage and local PDF/DOCX extraction + explicit suggestion approval.
- Curated multi-table Indian founder/startup schema with provenance, duplicate indexes, RLS, and 103-startup / 204-founder local seed migrations.
- Read-only `/discover` and `/discover/[slug]` UI with full-DB search, filters, URL state, pagination, co-founders, and transparent `MatchDetails` explanations.
- Email Studio draft CRUD, edit/preview, evidence panel, 3-step DB-enforced approval workflow, and `Add to Outreach` handoff.
- Outreach Tracker (`/outreach`) with approved-draft import, status transitions, follow-up date scheduling/cancellation, private notes, and activity timeline.
- Dashboard (`/dashboard`) wired to `profiles` and `outreach_records` with graceful per-section error handling.

---

## 9. Incomplete and Missing Work

1. **Founder Email Discovery `www.` bug:** `service.mjs:162` breaks scans for any startup URL with `www.`.
2. **Proactive AI Email Studio:** No automatic draft/subject generation on founder selection; no real LLM provider adapter (`openai`/provider integration absent); no standalone tone-rewrite action on existing drafts.
3. **Founder Database Depth & Coverage:** 97/103 startups lack `city`, `state`, `stage`, `founded_year`, and founder `bio`s, and are concentrated in one historical IITM Chennai portfolio.
4. **Full-Pool Matching & Bookmarks:** `DiscoverResults.tsx` pre-filters candidates by 8 keywords (`100` limit each) rather than scoring the full directory; `EmailStudioPage` dropdown caps at 100 cards; `saved_directory_founders` (`231000`) has no UI/server actions; `profiles` lacks `preferred_locations`.
5. **Auth / Dashboard Polish:** Login does not route incomplete users to `/onboarding`; Dashboard lacks `followUpsDue` and saved/discovered founder stats.
6. **Documentation Consistency:** `DATA-METHODOLOGY.md` contradicts `FOUNDER-EMAIL-DISCOVERY.md`; matching methodology and combined 1,000-founder cost estimation need updating.

---

## 10. Prioritized Remaining Development Roadmap

*(Ordered by dependencies observed in code: fixing the email-discovery bug and enriching directory metadata directly unlock better recommendations, proactive studio drafting, and end-to-end flow.)*

### Essential Assignment Requirements
1. **Fix Founder Email Discovery & Verify Pipeline:** Fix the `site.domain` vs `site.hostname` bug in `src/lib/founder-email-discovery/service.mjs:162`, verify against live verified websites (e.g., Meesho/PhonePe/Swiggy), and apply/verify all 13 migrations on the target Supabase project.
2. **Complete & Enrich Indian Founder Database:** Populate missing `city`, `state`, `stage`, `founded_year`, and founder `bio`s on existing records and expand beyond IITM Chennai across Indian hubs/stages so matching factors (education, location, stage) have data to compare.
3. **Upgrade Indeed-Style Personalized Recommendations:** Add `preferred_locations` to `profiles` (or preferences), broaden candidate retrieval beyond the 8-term/100-row cap for small-to-medium directories, and surface personalized recommendations prominently.
4. **Build Proactive AI Email Studio:** Implement a real server-side AI provider adapter (while keeping local fallback), auto-generate an initial tailored suggestion panel with `"Use this draft"` immediately when a founder is selected (before typing), and add a dedicated `"Change tone"` rewrite operation for existing body text.
5. **Connect Discovery, Email Discovery, Bookmarks & Email Studio:** Wire `saved_directory_founders` (`231000`) into `/discover` and `/email-studio`, remove the 100-card dropdown ceiling (use search/async lookup or full card load), and surface saved/discovered founder emails directly inside Email Studio's recipient selector.
6. **Complete Assignment Documentation:** Reconcile `DATA-METHODOLOGY.md` with `FOUNDER-EMAIL-DISCOVERY.md`, document matching weights/scoring/limitations, add combined cost estimation per 1,000 founders (curation + discovery + LLM), and update `README.md` with migrations `210000`–`231000`.

### Product Improvements
7. **Outreach Tracker Enhancements:** Add bulk status filters/due-today reminders, CSV export of user-owned records, and quick link back to create follow-up drafts in Email Studio.
8. **Dashboard Enhancements:** Add `Follow-ups due` metric card (reusing `loadTrackerStats` logic), saved/discovered founder counts, and a personalized recommended-founders widget.
9. **Onboarding & Auth UX Polish:** Redirect users with `onboarding_completed = false` to `/onboarding` after login; disable/clarify the `Continue` button on failed resume extraction; warn when approved resume list items hit max caps (`20`/`10`).

### Optional Future Enhancements
10. **Optional External Integrations:** Opt-in Gmail/OAuth send-from-user-account or calendar reminders (currently out of scope by design).
11. **Materialized Search / Scale:** Materialize `directory_founder_cards.search_vector` and move matching/ranking to SQL/RPC if the directory scales to tens of thousands of rows.

---

## 11. Important Files and Their Purposes

| File Path | Purpose |
|---|---|
| `src/proxy.ts` & `src/lib/supabase/proxy.ts` | Session refresh (`getClaims()`) and route protection for workspace paths |
| `src/app/(app)/layout.tsx` | Server-side auth gate and `AppShell` workspace chrome |
| `src/app/onboarding/page.tsx` & `src/components/onboarding/OnboardingFlow.tsx` | 4-step onboarding UI, local resume extraction trigger, step persistence |
| `src/components/onboarding/profile-storage.ts` | RLS-scoped `profiles` load/upsert and private `resumes` Storage upload/cleanup |
| `src/components/onboarding/resume-extractor.mjs` & `resume-parser.mjs` | Local PDF.js / Mammoth text extraction and heuristic suggestion parser |
| `src/lib/directory/directory-core.mjs` & `read.ts` & `admin.ts` | Shared directory validation, search, duplicate checks, RLS reads, service-role writer |
| `src/lib/matching/founder-match.mjs` & `founder-bios.mjs` | Deterministic multi-factor scorer (`skill`, `industry`, `education`, `project`, `location`) |
| `src/app/(app)/discover/page.tsx` & `DiscoverResults.tsx` | Recommendation mode, full-DB browse/search/filter UI, pagination |
| `src/app/(app)/discover/[slug]/page.tsx` & `FounderEmailDiscovery.tsx` | Founder profile, co-founders, provenance, and email discovery UI |
| `src/app/api/founder-email-discovery/route.ts` & `src/lib/founder-email-discovery/*` | SSRF-safe public-page scanner, MX checker, per-user run/contact persistence |
| `src/app/(app)/email-studio/page.tsx`, `actions.ts`, `EmailStudio.tsx` | Draft editor, preview, evidence, review checklist, approval transitions |
| `src/app/api/email-studio/generate/route.ts` & `src/lib/email-generation/generator.mjs` | Server-verified context assembly and local template generator |
| `src/app/(app)/outreach/page.tsx`, `actions.ts`, `OutreachTracker.tsx` | Approved-draft tracking, status transitions, follow-ups, notes, timeline |
| `src/app/(app)/dashboard/page.tsx` & `src/components/dashboard/dashboard-loader.ts` | Parallel dashboard loader (`profiles` + `outreach_records` stats/recent) |
| `supabase/migrations/20261207120000..231000.sql` | Complete Postgres + Storage schema, RLS policies, triggers, and seed data |

---

## 12. Technical Risks and Known Blockers

1. **Remote Supabase Migration Drift (UNKNOWN):** Application code expects migrations `120000`–`231000`. If `180000`–`231000` are not applied remotely, Email Studio, Outreach Tracker, Email Discovery, and expanded directory features will fail with unavailable/missing-table errors.
2. **Broken `www.` Scanning in Email Discovery (`src/lib/founder-email-discovery/service.mjs:162`):** Passing `site.hostname` to `getOfficialPage` causes `off_domain_redirect` on all `www.` startup domains.
3. **Sparse Metadata on 97 IITM Seed Startups:** Missing `bio`, `city`, `state`, and `stage` on 97/103 startups weakens deterministic matching and causes `education`/`location` factors to remain unscored.
4. **Email Studio 100-Card Dropdown Limit (`src/app/(app)/email-studio/page.tsx:48`):** With 218 local seed founder-startup links, over half of the directory cannot be selected from the Email Studio dropdown unless deep-linked from `/discover`.
5. **Keyword-Capped Recommendation Pool (`src/components/founders/DiscoverResults.tsx:155-162`):** Fetching `100` rows per top 8 profile keywords can silently miss relevant candidates as the directory grows.
6. **Documentation / Methodology Contradiction:** `DATA-METHODOLOGY.md` explicitly denies the existence of founder email discovery despite `FOUNDER-EMAIL-DISCOVERY.md` and `210000` implementing it.

---

## 13. Recommended Next Development Task

**Fix the `www.` host-comparison bug in Founder Email Discovery and verify live Supabase migrations.**

1. In `src/lib/founder-email-discovery/service.mjs` (line 162), pass `site.domain` (matching line 150 for `robots.txt`) instead of `site.hostname` to `getOfficialPage`, and add a unit test in `tests/founder-email-discovery.test.mjs` covering `https://www.` startup URLs.
2. Verify in the target Supabase project that all 13 migrations (`20261207120000` through `20261207231000`) are applied in order (using `supabase/tests/*.sql` on a non-production project).
3. Immediately afterward, proceed to **enriching founder/startup records (`city`, `state`, `stage`, `bio`)** and implementing **proactive AI Email Studio generation** (with a real server-side LLM provider option).
