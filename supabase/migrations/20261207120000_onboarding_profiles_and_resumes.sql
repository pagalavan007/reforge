-- ============================================================================
-- ReachForge Set 5B: profiles table, Row Level Security and the private resume bucket.
--
-- Safe to run more than once, and safe if a `profiles` table or a `resumes` bucket
-- already exists: every step is "create if missing" / "replace". Run it in the Supabase
-- Dashboard (SQL Editor) or with `supabase db push`. It contains no secrets.
--
-- What it sets up
--   1. public.profiles       one row per auth user (id = auth.users.id), onboarding data
--   2. Row Level Security    a user can read, insert and update ONLY their own row; no deletes
--   3. Column privileges     users cannot write id-forging or server-controlled columns
--   4. Auto-create trigger   a new sign-up gets an incomplete profile row (backfilled for old users)
--   5. Storage bucket        private `resumes`: PDF/DOCX only, 5 MB max
--   6. Storage policies      a user can touch only <their user id>/resume.pdf or resume.docx
--
-- Keep the option lists below in step with src/components/onboarding/onboarding-data.ts.
-- ============================================================================


-- ---------------------------------------------------------------------------
-- 1. Table
-- ---------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade
);

-- Columns are added one by one so this also upgrades a pre-existing, thinner `profiles` table.
alter table public.profiles
  add column if not exists full_name               text,
  add column if not exists college                 text,
  add column if not exists degree                  text,
  add column if not exists branch                  text,
  add column if not exists graduation_year         smallint,
  add column if not exists skills                  text[] not null default '{}',
  add column if not exists interests               text[] not null default '{}',
  add column if not exists experience              text,
  add column if not exists portfolio_url           text,
  add column if not exists github_url              text,
  add column if not exists linkedin_url            text,
  add column if not exists preferred_domains       text[] not null default '{}',
  add column if not exists preferred_stages        text[] not null default '{}',
  add column if not exists opportunity_types       text[] not null default '{}',
  add column if not exists work_arrangements       text[] not null default '{}',
  add column if not exists career_goals            text,
  add column if not exists resume_path             text,
  add column if not exists resume_file_name        text,
  add column if not exists resume_file_size        integer,
  add column if not exists onboarding_completed    boolean not null default false,
  add column if not exists onboarding_completed_at timestamptz,
  add column if not exists created_at              timestamptz not null default now(),
  add column if not exists updated_at              timestamptz not null default now();

comment on table  public.profiles is 'Onboarding profile, career preferences and resume reference. One row per user.';
comment on column public.profiles.resume_path is 'Path inside the private `resumes` bucket: <user id>/resume.pdf or <user id>/resume.docx.';
comment on column public.profiles.onboarding_completed is 'True only once every required field and the resume are saved (enforced by profiles_complete_requires_data).';


-- ---------------------------------------------------------------------------
-- 2. Constraints
-- ---------------------------------------------------------------------------

-- Array helper: at most `max_items` entries, none empty or longer than `max_len`.
create or replace function public.rf_text_array_ok(arr text[], max_items integer, max_len integer)
returns boolean
language sql
immutable
parallel safe
set search_path = ''
as $$
  select arr is not null
     and coalesce(cardinality(arr), 0) <= max_items
     and not exists (
       select 1 from unnest(arr) as e
       where e is null or char_length(btrim(e)) = 0 or char_length(e) > max_len
     )
$$;

-- Adds a CHECK constraint only if one with that name is missing.
create or replace function pg_temp.rf_add_check(cname text, expr text)
returns void
language plpgsql
as $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = cname and conrelid = 'public.profiles'::regclass
  ) then
    execute format('alter table public.profiles add constraint %I check (%s)', cname, expr);
  end if;
end
$$;

select pg_temp.rf_add_check('profiles_full_name_len',  'full_name is null or char_length(btrim(full_name)) between 2 and 80');
select pg_temp.rf_add_check('profiles_college_len',    'college is null or char_length(btrim(college)) between 2 and 120');
select pg_temp.rf_add_check('profiles_degree_len',     'degree is null or char_length(btrim(degree)) between 2 and 60');
select pg_temp.rf_add_check('profiles_branch_len',     'branch is null or char_length(btrim(branch)) between 2 and 80');
select pg_temp.rf_add_check('profiles_grad_year_range','graduation_year is null or graduation_year between 2000 and 2100');
select pg_temp.rf_add_check('profiles_experience_len', 'experience is null or char_length(experience) <= 600');
select pg_temp.rf_add_check('profiles_goals_len',      'career_goals is null or char_length(career_goals) <= 500');

select pg_temp.rf_add_check('profiles_skills_ok',      'public.rf_text_array_ok(skills, 20, 40)');
select pg_temp.rf_add_check('profiles_interests_ok',   'public.rf_text_array_ok(interests, 10, 40)');

-- Links must be http(s) and point at the right site.
select pg_temp.rf_add_check('profiles_portfolio_url',  $c$portfolio_url is null or (char_length(portfolio_url) <= 200 and portfolio_url ~* '^https?://[^\s]+$')$c$);
select pg_temp.rf_add_check('profiles_github_url',     $c$github_url is null or (char_length(github_url) <= 200 and github_url ~* '^https?://(www\.)?github\.com/[^\s]+$')$c$);
select pg_temp.rf_add_check('profiles_linkedin_url',   $c$linkedin_url is null or (char_length(linkedin_url) <= 200 and linkedin_url ~* '^https?://([a-z0-9-]+\.)*linkedin\.com/[^\s]+$')$c$);

-- Closed lists for the four preference questions.
select pg_temp.rf_add_check('profiles_domains_ok', $c$public.rf_text_array_ok(preferred_domains, 14, 40) and preferred_domains <@ array[
  'Full Stack','Frontend','Backend','AI / ML','Data Science','Data Engineering','Cybersecurity',
  'Cloud & DevOps','Mobile','Product Management','UI / UX Design','Blockchain','Embedded & IoT','Quality & Testing']::text[]$c$);
select pg_temp.rf_add_check('profiles_stages_ok', $c$public.rf_text_array_ok(preferred_stages, 5, 40) and preferred_stages <@ array[
  'Pre-seed','Seed','Series A','Series B and later','Open to any stage']::text[]$c$);
select pg_temp.rf_add_check('profiles_opportunities_ok', $c$public.rf_text_array_ok(opportunity_types, 5, 40) and opportunity_types <@ array[
  'Internship','Full-time','Part-time','Freelance / contract','Mentorship']::text[]$c$);
select pg_temp.rf_add_check('profiles_arrangements_ok', $c$public.rf_text_array_ok(work_arrangements, 4, 40) and work_arrangements <@ array[
  'Remote','Hybrid','On-site','Flexible']::text[]$c$);

-- The resume path can only point at the owner's own folder, with one of the two allowed names.
select pg_temp.rf_add_check('profiles_resume_path_own', $c$resume_path is null or resume_path in (id::text || '/resume.pdf', id::text || '/resume.docx')$c$);
select pg_temp.rf_add_check('profiles_resume_meta', $c$(resume_file_name is null or char_length(resume_file_name) <= 255)
  and (resume_file_size is null or resume_file_size between 1 and 5242880)$c$);

-- "Complete" is only possible when every required piece is present. This is the database's
-- own guarantee, independent of the app: no client can mark itself complete with gaps.
select pg_temp.rf_add_check('profiles_complete_requires_data', $c$onboarding_completed = false or (
  full_name is not null and college is not null and degree is not null and branch is not null
  and graduation_year is not null
  and cardinality(skills) >= 1 and cardinality(interests) >= 1
  and cardinality(preferred_domains) >= 1 and cardinality(preferred_stages) >= 1
  and cardinality(opportunity_types) >= 1 and cardinality(work_arrangements) >= 1
  and resume_path is not null)$c$);


-- ---------------------------------------------------------------------------
-- 3. Server-controlled columns: timestamps, immutable id
-- ---------------------------------------------------------------------------
create or replace function public.rf_profiles_before_write()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();

  if tg_op = 'INSERT' then
    new.created_at := now();
  else
    new.id := old.id;
    new.created_at := old.created_at;
  end if;

  -- onboarding_completed_at is stamped here, never accepted from a client.
  if new.onboarding_completed then
    if tg_op = 'INSERT' or old.onboarding_completed_at is null or not old.onboarding_completed then
      new.onboarding_completed_at := now();
    else
      new.onboarding_completed_at := old.onboarding_completed_at;
    end if;
  else
    new.onboarding_completed_at := null;
  end if;

  return new;
end
$$;

drop trigger if exists rf_profiles_before_write on public.profiles;
create trigger rf_profiles_before_write
  before insert or update on public.profiles
  for each row execute function public.rf_profiles_before_write();


-- ---------------------------------------------------------------------------
-- 4. Row Level Security
-- ---------------------------------------------------------------------------
alter table public.profiles enable row level security;

drop policy if exists "rf_profiles_select_own" on public.profiles;
create policy "rf_profiles_select_own" on public.profiles
  for select to authenticated
  using ((select auth.uid()) = id);

drop policy if exists "rf_profiles_insert_own" on public.profiles;
create policy "rf_profiles_insert_own" on public.profiles
  for insert to authenticated
  with check ((select auth.uid()) = id);

drop policy if exists "rf_profiles_update_own" on public.profiles;
create policy "rf_profiles_update_own" on public.profiles
  for update to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

-- There is deliberately NO delete policy and no policy for `anon`: signed-out visitors and
-- other users see nothing, and nobody can remove a profile through the API.

-- Column-level privileges on top of RLS. created_at, updated_at and onboarding_completed_at are
-- not writable by clients at all (the trigger above sets them).
revoke all on table public.profiles from anon, authenticated;
grant select on table public.profiles to authenticated;
grant insert (
  id, full_name, college, degree, branch, graduation_year, skills, interests, experience,
  portfolio_url, github_url, linkedin_url, preferred_domains, preferred_stages,
  opportunity_types, work_arrangements, career_goals, resume_path, resume_file_name,
  resume_file_size, onboarding_completed
) on table public.profiles to authenticated;
-- `id` is listed for update only because an upsert names it; RLS and the trigger keep it unchanged.
grant update (
  id, full_name, college, degree, branch, graduation_year, skills, interests, experience,
  portfolio_url, github_url, linkedin_url, preferred_domains, preferred_stages,
  opportunity_types, work_arrangements, career_goals, resume_path, resume_file_name,
  resume_file_size, onboarding_completed
) on table public.profiles to authenticated;


-- ---------------------------------------------------------------------------
-- 5. New users get an (incomplete) profile row automatically
-- ---------------------------------------------------------------------------
create or replace function public.rf_handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  n text;
begin
  n := btrim(regexp_replace(coalesce(new.raw_user_meta_data ->> 'full_name', ''), '\s+', ' ', 'g'));
  if char_length(n) < 2 or char_length(n) > 80 then
    n := null;
  end if;

  insert into public.profiles (id, full_name)
  values (new.id, n)
  on conflict (id) do nothing;

  return new;
exception when others then
  -- Never block a sign-up because of the profile row. The app creates it on first save instead.
  raise warning 'rf_handle_new_user failed for %: %', new.id, sqlerrm;
  return new;
end
$$;

revoke execute on function public.rf_handle_new_user() from public, anon, authenticated;

drop trigger if exists rf_on_auth_user_created on auth.users;
create trigger rf_on_auth_user_created
  after insert on auth.users
  for each row execute function public.rf_handle_new_user();

-- Existing accounts: an incomplete row each. They are NOT marked complete and are not
-- forced anywhere; the post-login redirect is unchanged.
insert into public.profiles (id, full_name)
select u.id,
       case when char_length(x.n) between 2 and 80 then x.n end
from auth.users u
cross join lateral (
  select btrim(regexp_replace(coalesce(u.raw_user_meta_data ->> 'full_name', ''), '\s+', ' ', 'g')) as n
) x
on conflict (id) do nothing;


-- ---------------------------------------------------------------------------
-- 6. Private resume bucket
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'resumes', 'resumes', false, 5242880,
  array[
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ]
)
on conflict (id) do update
  set public = false,
      file_size_limit = 5242880,
      allowed_mime_types = excluded.allowed_mime_types;


-- ---------------------------------------------------------------------------
-- 7. Storage policies (storage.objects already has RLS enabled by Supabase)
--    A signed-in user may use exactly two object names: <uid>/resume.pdf and <uid>/resume.docx.
--    No policy for `anon`, so signed-out requests and other users get nothing.
-- ---------------------------------------------------------------------------
drop policy if exists "rf_resumes_select_own" on storage.objects;
create policy "rf_resumes_select_own" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'resumes'
    and name in ((select auth.uid())::text || '/resume.pdf', (select auth.uid())::text || '/resume.docx')
  );

drop policy if exists "rf_resumes_insert_own" on storage.objects;
create policy "rf_resumes_insert_own" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'resumes'
    and name in ((select auth.uid())::text || '/resume.pdf', (select auth.uid())::text || '/resume.docx')
  );

-- Replacing a file (upload with upsert) needs update as well.
drop policy if exists "rf_resumes_update_own" on storage.objects;
create policy "rf_resumes_update_own" on storage.objects
  for update to authenticated
  using (
    bucket_id = 'resumes'
    and name in ((select auth.uid())::text || '/resume.pdf', (select auth.uid())::text || '/resume.docx')
  )
  with check (
    bucket_id = 'resumes'
    and name in ((select auth.uid())::text || '/resume.pdf', (select auth.uid())::text || '/resume.docx')
  );

-- Needed so switching from a PDF to a DOCX can remove the old file.
drop policy if exists "rf_resumes_delete_own" on storage.objects;
create policy "rf_resumes_delete_own" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'resumes'
    and name in ((select auth.uid())::text || '/resume.pdf', (select auth.uid())::text || '/resume.docx')
  );
