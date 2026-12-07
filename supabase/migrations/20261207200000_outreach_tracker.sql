-- Set 9A: private tracking records linked to approved Email Studio drafts.
create table if not exists public.outreach_records (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  draft_id uuid unique references public.outreach_emails(id) on delete set null,
  founder_id uuid references public.directory_founders(id) on delete set null,
  startup_id uuid references public.directory_startups(id) on delete set null,
  founder_name text,
  founder_role text,
  startup_name text,
  startup_industry text,
  recipient_email text not null default '',
  subject text not null default '',
  body text not null default '',
  status text not null default 'approved'
    check (status in ('draft', 'approved', 'sent', 'replied', 'follow_up', 'closed')),
  sent_at timestamptz,
  replied_at timestamptz,
  next_follow_up_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint outreach_records_recipient_len check (char_length(recipient_email) <= 254),
  constraint outreach_records_subject_len check (char_length(subject) <= 300),
  constraint outreach_records_body_len check (char_length(body) <= 10000)
);

create index if not exists outreach_records_user_activity_idx
  on public.outreach_records (user_id, updated_at desc, id desc);
create index if not exists outreach_records_user_status_idx
  on public.outreach_records (user_id, status, updated_at desc);
create index if not exists outreach_records_follow_up_idx
  on public.outreach_records (user_id, next_follow_up_at)
  where status = 'follow_up' and next_follow_up_at is not null;

alter table public.outreach_records enable row level security;
drop policy if exists rf_outreach_records_select_own on public.outreach_records;
create policy rf_outreach_records_select_own on public.outreach_records for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists rf_outreach_records_insert_own on public.outreach_records;
create policy rf_outreach_records_insert_own on public.outreach_records for insert to authenticated with check ((select auth.uid()) = user_id);
drop policy if exists rf_outreach_records_update_own on public.outreach_records;
create policy rf_outreach_records_update_own on public.outreach_records for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
drop policy if exists rf_outreach_records_delete_own on public.outreach_records;
create policy rf_outreach_records_delete_own on public.outreach_records for delete to authenticated using ((select auth.uid()) = user_id);
revoke all on table public.outreach_records from public, anon;
grant select, insert, update, delete on public.outreach_records to authenticated;

create table if not exists public.outreach_activities (
  id uuid primary key default gen_random_uuid(),
  outreach_id uuid not null references public.outreach_records(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  activity_type text not null check (activity_type in ('created', 'status_changed', 'follow_up_set', 'note')),
  from_status text,
  to_status text,
  note text,
  created_at timestamptz not null default now(),
  constraint outreach_activities_note_len check (note is null or char_length(note) <= 2000)
);
create index if not exists outreach_activities_record_date_idx on public.outreach_activities (outreach_id, created_at desc);
alter table public.outreach_activities enable row level security;
drop policy if exists rf_outreach_activities_select_own on public.outreach_activities;
create policy rf_outreach_activities_select_own on public.outreach_activities for select to authenticated
  using ((select auth.uid()) = user_id and exists (select 1 from public.outreach_records r where r.id = outreach_id and r.user_id = (select auth.uid())));
drop policy if exists rf_outreach_activities_note_insert_own on public.outreach_activities;
create policy rf_outreach_activities_note_insert_own on public.outreach_activities for insert to authenticated
  with check (activity_type = 'note' and note is not null and (select auth.uid()) = user_id and exists (select 1 from public.outreach_records r where r.id = outreach_id and r.user_id = (select auth.uid())));
revoke all on table public.outreach_activities from public, anon;
grant select, insert on public.outreach_activities to authenticated;

create or replace function public.rf_validate_outreach_record()
returns trigger language plpgsql security invoker set search_path = '' as $$
declare source_draft record;
begin
  if tg_op = 'INSERT' then
    if new.draft_id is null then raise exception 'Outreach records must be linked to an Email Studio draft'; end if;
    select e.* into source_draft from public.outreach_emails e
      where e.id = new.draft_id and e.user_id = (select auth.uid()) and e.user_id = new.user_id and e.status = 'approved';
    if not found then raise exception 'Only your approved email drafts can be added to outreach tracking'; end if;
    new.founder_id := source_draft.founder_id;
    new.startup_id := source_draft.startup_id;
    new.founder_name := source_draft.founder_name;
    new.founder_role := source_draft.founder_role;
    new.startup_name := source_draft.startup_name;
    new.startup_industry := source_draft.startup_industry;
    new.recipient_email := source_draft.recipient_email;
    new.subject := source_draft.subject;
    new.body := source_draft.body;
    new.status := 'approved';
    new.sent_at := null;
    new.replied_at := null;
  else
    if not (new.status = old.status
      or (old.status = 'draft' and new.status in ('approved', 'closed'))
      or (old.status = 'approved' and new.status in ('draft', 'sent', 'closed'))
      or (old.status = 'sent' and new.status in ('replied', 'follow_up', 'closed'))
      or (old.status = 'replied' and new.status in ('follow_up', 'closed'))
      or (old.status = 'follow_up' and new.status in ('sent', 'replied', 'closed'))
      or (old.status = 'closed' and new.status in ('draft', 'approved'))) then
      raise exception 'Invalid outreach status transition';
    end if;
    new.updated_at := now();
    -- These timestamps are set only by an explicit state transition, never trusted from client input.
    new.sent_at := old.sent_at;
    new.replied_at := old.replied_at;
    if old.status is distinct from new.status then
      if new.status = 'sent' then new.sent_at := coalesce(old.sent_at, now()); end if;
      if new.status = 'replied' then new.replied_at := coalesce(old.replied_at, now()); end if;
    end if;
  end if;
  return new;
end;
$$;
drop trigger if exists rf_outreach_records_validate on public.outreach_records;
create trigger rf_outreach_records_validate before insert or update on public.outreach_records
  for each row execute function public.rf_validate_outreach_record();

create or replace function public.rf_record_outreach_activity()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    insert into public.outreach_activities (outreach_id, user_id, activity_type, to_status)
    values (new.id, new.user_id, 'created', new.status);
  elsif old.status is distinct from new.status then
    insert into public.outreach_activities (outreach_id, user_id, activity_type, from_status, to_status)
    values (new.id, new.user_id, 'status_changed', old.status, new.status);
  elsif old.next_follow_up_at is distinct from new.next_follow_up_at then
    insert into public.outreach_activities (outreach_id, user_id, activity_type, note)
    values (new.id, new.user_id, 'follow_up_set', case when new.next_follow_up_at is null then 'Follow-up date cleared' else 'Follow-up date set' end);
  end if;
  return new;
end;
$$;
drop trigger if exists rf_outreach_records_activity on public.outreach_records;
create trigger rf_outreach_records_activity after insert or update on public.outreach_records
  for each row execute function public.rf_record_outreach_activity();

create or replace function public.rf_touch_outreach_record_on_activity()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.activity_type = 'note' then
    update public.outreach_records set updated_at = now()
      where id = new.outreach_id and user_id = new.user_id;
  end if;
  return new;
end;
$$;
drop trigger if exists rf_outreach_activity_touch_record on public.outreach_activities;
create trigger rf_outreach_activity_touch_record after insert on public.outreach_activities
  for each row execute function public.rf_touch_outreach_record_on_activity();
