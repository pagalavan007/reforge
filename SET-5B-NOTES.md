# Set 5B: database and resume storage

What this set does: the onboarding form (Set 5A) now saves to Supabase. Nothing about sign-in, the
look of the pages, or the landing site was changed.

## What changed

| Area | File |
| --- | --- |
| Database + storage + security | `supabase/migrations/20261207120000_onboarding_profiles_and_resumes.sql` |
| Load / save / upload helpers | `src/components/onboarding/profile-storage.ts` (new) |
| Form wiring (save on Continue, resume, finish) | `src/components/onboarding/OnboardingFlow.tsx` |
| Loads saved answers on the server | `src/app/onboarding/page.tsx` |
| Copy that said "not uploaded yet" | `ResumeStep.tsx`, `ReviewStep.tsx` |
| Link limit now applies to the saved (normalised) link | `src/components/onboarding/validation.ts` |
| Final button goes to the dashboard | `auth-routes.ts` (`AUTH_ROUTES.dashboard = "/dashboard"`) |
| Saving-state styles | `onboarding.css` (small block at the end) |

No new packages. No keys or secrets were added: the app still only uses the public URL and publishable key
that `src/lib/supabase/env.ts` already reads from `.env.local`.

## How saving works

* Continue on the resume step uploads the file to `resumes/<your user id>/resume.pdf` (or `.docx`) and saves its path.
* Continue on the profile and preferences steps saves those answers to your row in `public.profiles`.
* "Finish setup" uploads anything still pending, then writes everything and sets `onboarding_completed = true`
  in one statement. If anything fails, nothing is marked complete.
* If a save fails, the banner explains it, the fields stay as typed, and you stay on the same step.
* Leave halfway and come back to `/onboarding`: saved answers are loaded and you land on the first step that
  still needs something (or the review step if everything is there).
* The database enforces completeness itself: a row cannot be `onboarding_completed = true` with a missing required field.

## Before you run the app: apply the migration

### 1. Look at what already exists (read-only)

Supabase Dashboard, SQL Editor, run:

```sql
select column_name, data_type from information_schema.columns
 where table_schema = 'public' and table_name = 'profiles' order by ordinal_position;

select policyname, cmd from pg_policies where schemaname = 'public' and tablename = 'profiles';

select id, public, file_size_limit, allowed_mime_types from storage.buckets;
```

Empty results mean nothing exists yet. Any existing `profiles` table is kept: the migration only adds what is
missing and never drops anything.

### 2. Apply it

Either paste the whole migration file into the SQL Editor and Run, or with the CLI: `supabase db push`.
It is safe to run twice.

### 3. Confirm

```sql
select relrowsecurity from pg_class where oid = 'public.profiles'::regclass;           -- true
select id, public, file_size_limit from storage.buckets where id = 'resumes';           -- public = false, 5242880
select policyname, cmd from pg_policies where schemaname = 'public' and tablename = 'profiles';
select policyname, cmd from pg_policies where schemaname = 'storage' and policyname like 'rf_resumes%';
```

## Run it

```
npm install        # only if node_modules is missing
npm run lint
npm run build
npm run dev
```

Open http://localhost:3000, sign in (or sign up and confirm the email) and go to `/onboarding`.

## What to check yourself

1. **Happy path.** Add a PDF, fill the profile and preferences, press Finish setup.
   You should see "You're all set" and a **Go to dashboard** button.
   Table Editor, `profiles`: your row has the answers, `resume_path` = `<your id>/resume.pdf`,
   `onboarding_completed` = true and `onboarding_completed_at` filled.
   Storage, `resumes`: a folder named with your user id holding `resume.pdf`.
2. **Resume later.** Sign in as a fresh account, upload the resume, finish the profile step, then close the tab.
   Open `/onboarding` again: your answers are back and you are on the preferences step. In the table,
   `onboarding_completed` is still false.
3. **Failure keeps your answers.** On the preferences step, DevTools, Network, set "Offline", press Continue.
   A red notice appears, nothing is lost, you stay on the step. Go back online and press Continue again.
4. **Bad files.** Try a `.doc`, a file over 5 MB, and a `.txt` renamed to `.pdf`. All are refused with a message.
5. **Replace.** Upload a PDF, finish, come back and replace it with a DOCX. Storage should end up with only `resume.docx`,
   and `resume_path` ends in `.docx`.
6. **Privacy.** Sign in as a second account: `/onboarding` shows only that account's data. Opening
   `https://<your-project>.supabase.co/storage/v1/object/public/resumes/<id>/resume.pdf` in a signed-out window
   must NOT download the file.
7. **Dashboard button.** It goes to `/dashboard`, which shows a 404 until the dashboard set is built. That is expected.

## Not done on purpose

* At the time of Set 5B, resume parsing and the dashboard were not included. Resume parsing is implemented in Set 5C; the dashboard remains unfinished.
* Sign-in still lands on `/` (unchanged). To bring someone with unfinished onboarding back automatically,
  the login redirect would need to check `onboarding_completed`. Say the word and it is a small follow-up.
* `/dashboard` is not yet in the proxy's protected list; add it when the page exists.
