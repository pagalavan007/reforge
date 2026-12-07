# ReachForge

ReachForge helps Indian students and early-career builders find relevant startup founders, prepare evidence-based introductions, and track outreach they choose to manage.

## Features

- Email-confirmed signup, sign-in, password recovery, and protected authenticated routes.
- Guided onboarding with private PDF/DOCX resume storage and local text extraction. Resume suggestions require user review before profile changes are saved.
- Profile and resume management at `/profile` and `/resume`; account security links at `/settings`.
- Founder and Indian startup discovery at `/discover`, with source details, verification status, search and filters.
- Persistent, user-owned founder bookmarks at `/saved-founders`.
- Deterministic, explainable founder matching from saved profile information.
- Email Studio at `/email-studio`, with automatic evidence-aware suggestions, editable drafts, subject ideas, tone/rewrite tools and review workflow.
- Outreach Tracker at `/outreach`, linked to approved drafts, with manual status updates, activity history, private notes, and follow-up scheduling.
- User-specific dashboard metrics and recent tracked activity.

ReachForge can check verified startup websites for publicly listed founder-associated email addresses, but it does not infer addresses, verify individual mailboxes, send cold emails, or connect to Gmail/SMTP. It does not claim sent/replied status unless the signed-in user records that status. Email generation defaults to deterministic local templates; an operator may enable the server-only OpenAI Responses API provider.

## Technology

- Next.js 16.5 App Router with Cache Components, React 19, and TypeScript.
- Supabase Auth, Postgres, Row Level Security, and private Storage.
- PDF.js and Mammoth for client-side PDF/DOCX resume text extraction.
- Node's built-in test runner and ESLint.

## Architecture

- `src/app/(app)/layout.tsx` authenticates the app shell; protected server pages and server actions also verify signed claims.
- `src/lib/supabase/server.ts` creates a request-scoped cookie client. `src/lib/supabase/client.ts` creates the browser client with only the public publishable key.
- `src/components/onboarding/profile-storage.ts` reads and saves the authenticated user's profile and resume. The resume bucket is private; text extraction runs locally in the browser.
- `src/lib/directory/read.ts` reads the shared reference directory through authenticated RLS. `src/lib/directory/admin.ts` is the only runtime source file that reads `SUPABASE_SERVICE_ROLE_KEY` and is server-only.
- `src/lib/matching/founder-match.mjs` calculates explainable matches without an LLM.
- `src/lib/email-generation/generator.mjs` generates text locally from approved profile fields and verified directory context. `src/app/api/email-studio/generate/route.ts` reloads that context server-side.
- `outreach_emails` stores user-owned drafts; `outreach_records` stores tracked snapshots; `outreach_activities` stores private notes and status history. RLS and database triggers enforce owner scope, approved-draft import, duplicate prevention, status transitions, and timestamps.

## Local setup

1. Install Node.js compatible with the lockfile and run `npm ci`.
2. Copy `.env.example` to `.env.local` and fill in the Supabase project URL and publishable key. Never use a service-role key as a `NEXT_PUBLIC_` variable.
3. Apply the Supabase migrations in filename order (see below), then configure Auth URLs and the private resume Storage bucket/policies.
4. Run `npm run dev` and open `http://localhost:3000`.

The app uses `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. Set `EMAIL_GENERATION_PROVIDER=local` (default) or `openai`. For OpenAI, configure server-only `OPENAI_API_KEY`; `OPENAI_MODEL` defaults to `gpt-5.4-mini`. `EMAIL_GENERATION_FALLBACK=local` enables explicit local fallback when the provider is unavailable; the response identifies that fallback. External generation sends a bounded subset of approved profile fields and verified directory context, never the resume file. The API uses a 15-second timeout and a process-local limit of 30 requests per user per 10 minutes. `SUPABASE_SERVICE_ROLE_KEY` is only needed for trusted directory-maintenance scripts or server-only admin tasks.

## Database setup

Apply every file in `supabase/migrations/` in ascending filename order. The local set now contains 15 migrations covering profiles/resume storage, preferred locations (`20261207232100_profile_preferred_locations.sql`), the curated directory and cross-ecosystem expansion, Email Studio, review workflow, and the Outreach Tracker. The tracker depends on the earlier `outreach_emails` and directory tables. The newest directory migration is generated from the cited JSON batch by `scripts/generate-directory-migration.mjs`.

The simplest setup for this checkout is to run each SQL file in Supabase SQL Editor, in filename order. For CLI use, first install the Supabase CLI and initialize/configure a Supabase project directory (this checkout currently has migration files but no `supabase/config.toml`), sign in and link the intended project, inspect migration history and any remote schema drift, then use `supabase db push --remote`. Supabase CLI v3 targets local by default; the `--remote` flag is required to intentionally target the linked hosted project. See the [CLI guide](https://supabase.com/docs/guides/local-development/cli/getting-started) and [migration guide](https://supabase.com/docs/guides/local-development/database-migrations).

The Supabase SQL verification scripts are under `supabase/tests/`. Run them only against a development/test database. They use rollback-based checks and do not replace a live authenticated browser test.

## API and ownership notes

- `POST /api/email-studio/generate` verifies the signed-in user, reloads profile and founder context server-side, validates bounded input, applies a process-local rate limit, and returns a provider label. `GET /api/directory/founders?q=...` provides authenticated search for Email Studio.
- `POST /api/founder-email-discovery` checks public pages for listed emails; `GET /api/outreach/export` exports only the signed-in user's tracker rows and notes.
- Private tables (`profiles`, `outreach_emails`, `outreach_records`, `outreach_activities`, `saved_directory_founders`, discovery runs/contacts) rely on owner-scoped RLS. Server actions also filter by the verified user id. Directory reads use the signed-in client and never expose private contact columns.
- Matching defaults and candidate coverage behavior are documented in [DATA-METHODOLOGY.md](DATA-METHODOLOGY.md). Email discovery request bounds and evidence labels are in [FOUNDER-EMAIL-DISCOVERY.md](FOUNDER-EMAIL-DISCOVERY.md).

## Tests and checks

```powershell
npm test
npm run test:resume
npm run test:dashboard
npm run test:directory
npm run test:discover
npm run test:match
npm run test:email
npm run test:email-generation
npm run test:outreach
npm run test:auth
npm run lint
npm run build
```

Unit tests use local fixtures and fake Supabase clients; they do not prove live RLS, Auth redirect, Storage policy, or production deployment behavior. Run SQL verification and authenticated isolation checks in a non-production Supabase project before release.

## Deployment outline

1. Push the reviewed application to a Git repository and import it into Vercel.
2. Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` in Vercel Preview and Production environments. Set `EMAIL_GENERATION_PROVIDER=local` only if you want to make that default explicit. Do not add a service-role key for normal app behavior.
3. Apply migrations in order to the intended Supabase project and check the resulting tables, RLS policies, private `resumes` bucket, and Storage policies.
4. Set the Supabase Site URL to the production origin and add local, production, and carefully scoped Preview origins to allowed redirect URLs. Signup uses `/auth/confirm`; password recovery returns through `/auth/confirm?next=/reset-password`. See [Supabase redirect URL configuration](https://supabase.com/docs/guides/auth/redirect-urls).
5. Deploy a Vercel Preview first. Test signup/confirmation, password reset, onboarding, resume upload, discovery, matching, draft review, duplicate tracker prevention, status changes, notes, and RLS with two test accounts.
6. Promote only after Preview and production build checks pass. No cold email is sent by this application.

This checkout currently has no Git remote configured and no Supabase CLI installed. Production migrations, Vercel linking, and live RLS/Auth/Storage checks have not been performed from this workspace.

## Data and sourcing

See [SET-7A-NOTES.md](SET-7A-NOTES.md) for the directory schema, source records and verification method, and [DATA-METHODOLOGY.md](DATA-METHODOLOGY.md) for data limitations, ethical sourcing and cost accounting.
