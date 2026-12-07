-- User-owned history for public founder-email discovery. This stays separate from the
-- curated, read-only founder directory and never changes or enriches its shared seed rows.
create table if not exists public.founder_email_discovery_runs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  founder_id uuid not null references public.directory_founders (id) on delete cascade,
  status text not null check (status in ('running', 'completed', 'unavailable', 'failed')),
  results jsonb not null default '[]'::jsonb,
  notes text,
  websites_checked integer not null default 0 check (websites_checked >= 0),
  pages_attempted integer not null default 0 check (pages_attempted >= 0),
  pages_checked integer not null default 0 check (pages_checked >= 0),
  started_at timestamptz not null default now(),
  completed_at timestamptz,
  constraint founder_email_discovery_results_array check (jsonb_typeof(results) = 'array'),
  constraint founder_email_discovery_notes_length check (notes is null or char_length(notes) <= 1000)
);

create index if not exists founder_email_discovery_user_founder_recent_idx
  on public.founder_email_discovery_runs (user_id, founder_id, started_at desc);
create unique index if not exists founder_email_discovery_one_running_idx
  on public.founder_email_discovery_runs (user_id, founder_id) where status = 'running';

alter table public.founder_email_discovery_runs enable row level security;

drop policy if exists "rf_founder_email_discovery_select_own" on public.founder_email_discovery_runs;
create policy "rf_founder_email_discovery_select_own" on public.founder_email_discovery_runs
  for select to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "rf_founder_email_discovery_insert_own" on public.founder_email_discovery_runs;
create policy "rf_founder_email_discovery_insert_own" on public.founder_email_discovery_runs
  for insert to authenticated with check ((select auth.uid()) = user_id);

drop policy if exists "rf_founder_email_discovery_update_own" on public.founder_email_discovery_runs;
create policy "rf_founder_email_discovery_update_own" on public.founder_email_discovery_runs
  for update to authenticated using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "rf_founder_email_discovery_delete_own" on public.founder_email_discovery_runs;
create policy "rf_founder_email_discovery_delete_own" on public.founder_email_discovery_runs
  for delete to authenticated using ((select auth.uid()) = user_id);

revoke all on table public.founder_email_discovery_runs from public, anon;
grant select, insert, update, delete on table public.founder_email_discovery_runs to authenticated;

-- One current saved contact per user/founder/address. Repeated discoveries update the
-- same contact while the run table retains the full evidence history.
create table if not exists public.founder_email_contacts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  founder_id uuid not null references public.directory_founders (id) on delete cascade,
  startup_id uuid references public.directory_startups (id) on delete set null,
  startup_slug text,
  startup_name text,
  discovery_run_id uuid references public.founder_email_discovery_runs (id) on delete set null,
  email text not null,
  email_normalized text generated always as (lower(btrim(email))) stored,
  status text not null check (status in ('DISCOVERED', 'INFERRED', 'DOMAIN_VALID', 'VERIFIED', 'UNVERIFIED')),
  verification_status text not null check (verification_status in ('DOMAIN_VALID', 'UNVERIFIED')),
  source_name text not null,
  source_url text,
  method text not null,
  association text not null check (association in ('founder_mentioned_near_address', 'founder_name_in_address')),
  confidence text not null,
  notes text not null,
  discovered_at timestamptz not null,
  verification_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint founder_email_contacts_email_syntax check (
    char_length(email) between 3 and 254 and email = btrim(email) and email = lower(email)
    and email ~ '^[^[:space:]@<>]+@[^[:space:]@<>]+[.][^[:space:]@<>]+$'
  ),
  constraint founder_email_contacts_source_url check (source_url is null or (char_length(source_url) <= 500 and source_url ~* '^https://[^[:space:]]+$')),
  constraint founder_email_contacts_text_lengths check (
    char_length(source_name) between 1 and 160 and char_length(method) between 1 and 160
    and char_length(confidence) between 1 and 80 and char_length(notes) <= 500
    and (startup_slug is null or char_length(startup_slug) between 2 and 80)
    and (startup_name is null or char_length(startup_name) between 1 and 120)
  )
);

create unique index if not exists founder_email_contacts_user_founder_email_key
  on public.founder_email_contacts (user_id, founder_id, email_normalized);
create index if not exists founder_email_contacts_user_founder_recent_idx
  on public.founder_email_contacts (user_id, founder_id, discovered_at desc);

alter table public.founder_email_contacts enable row level security;

drop policy if exists "rf_founder_email_contacts_select_own" on public.founder_email_contacts;
create policy "rf_founder_email_contacts_select_own" on public.founder_email_contacts
  for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "rf_founder_email_contacts_insert_own" on public.founder_email_contacts;
create policy "rf_founder_email_contacts_insert_own" on public.founder_email_contacts
  for insert to authenticated with check ((select auth.uid()) = user_id);
drop policy if exists "rf_founder_email_contacts_update_own" on public.founder_email_contacts;
create policy "rf_founder_email_contacts_update_own" on public.founder_email_contacts
  for update to authenticated using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
drop policy if exists "rf_founder_email_contacts_delete_own" on public.founder_email_contacts;
create policy "rf_founder_email_contacts_delete_own" on public.founder_email_contacts
  for delete to authenticated using ((select auth.uid()) = user_id);

revoke all on table public.founder_email_contacts from public, anon;
grant select, insert, update, delete on table public.founder_email_contacts to authenticated;

comment on table public.founder_email_contacts is
  'Private, deduplicated per-user contact findings. A public discovery is not a verified mailbox.';

comment on table public.founder_email_discovery_runs is
  'Private per-user history of evidence-based public founder email checks. Directory founder data remains unchanged.';
