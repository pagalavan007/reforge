-- ReachForge Set 8A: user-owned Email Studio drafts.
-- Safe to re-run. There are no email sending credentials or delivery operations here.

create table if not exists public.outreach_emails (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  founder_id uuid references public.directory_founders (id) on delete set null,
  startup_id uuid references public.directory_startups (id) on delete set null,
  founder_name text,
  founder_role text,
  startup_name text,
  startup_industry text,
  recipient_email text not null default '',
  subject text not null default '',
  body text not null default '',
  status text not null default 'draft'
    check (status in ('draft', 'ready_for_review', 'approved')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint outreach_emails_recipient_length check (char_length(recipient_email) <= 254),
  constraint outreach_emails_subject_length check (char_length(subject) <= 300),
  constraint outreach_emails_body_length check (char_length(body) <= 10000)
);

create index if not exists outreach_emails_user_updated_idx
  on public.outreach_emails (user_id, updated_at desc);

alter table public.outreach_emails enable row level security;

drop policy if exists "rf_outreach_emails_select_own" on public.outreach_emails;
create policy "rf_outreach_emails_select_own" on public.outreach_emails
  for select to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "rf_outreach_emails_insert_own" on public.outreach_emails;
create policy "rf_outreach_emails_insert_own" on public.outreach_emails
  for insert to authenticated with check ((select auth.uid()) = user_id);

drop policy if exists "rf_outreach_emails_update_own" on public.outreach_emails;
create policy "rf_outreach_emails_update_own" on public.outreach_emails
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "rf_outreach_emails_delete_own" on public.outreach_emails;
create policy "rf_outreach_emails_delete_own" on public.outreach_emails
  for delete to authenticated using ((select auth.uid()) = user_id);

revoke all on table public.outreach_emails from public, anon;
grant select, insert, update, delete on table public.outreach_emails to authenticated;
