-- Read-only schema/RLS verification. Run after all migrations in a development database.
begin;
do $$
declare enabled boolean;
begin
  select c.relrowsecurity into enabled
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relname = 'outreach_records';
  if enabled is distinct from true then raise exception 'outreach_records RLS is not enabled'; end if;
  select c.relrowsecurity into enabled
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relname = 'outreach_activities';
  if enabled is distinct from true then raise exception 'outreach_activities RLS is not enabled'; end if;

  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'outreach_records' and policyname = 'rf_outreach_records_select_own' and qual like '%auth.uid()%user_id%') then
    raise exception 'outreach_records owner SELECT policy is missing';
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'outreach_records' and policyname = 'rf_outreach_records_insert_own' and with_check like '%auth.uid()%user_id%') then
    raise exception 'outreach_records owner INSERT policy is missing';
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'outreach_records' and policyname = 'rf_outreach_records_update_own' and qual like '%auth.uid()%user_id%' and with_check like '%auth.uid()%user_id%') then
    raise exception 'outreach_records owner UPDATE policy is missing';
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'outreach_records' and policyname = 'rf_outreach_records_delete_own' and qual like '%auth.uid()%user_id%') then
    raise exception 'outreach_records owner DELETE policy is missing';
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'outreach_activities' and policyname = 'rf_outreach_activities_select_own' and qual like '%auth.uid()%') then
    raise exception 'outreach_activities owner SELECT policy is missing';
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'outreach_activities' and policyname = 'rf_outreach_activities_note_insert_own' and with_check like '%auth.uid()%') then
    raise exception 'outreach_activities note INSERT policy is missing';
  end if;
  if has_table_privilege('anon', 'public.outreach_records', 'select') or has_table_privilege('anon', 'public.outreach_activities', 'select') then
    raise exception 'anon must not read outreach data';
  end if;
  if not has_table_privilege('authenticated', 'public.outreach_records', 'select') or not has_table_privilege('authenticated', 'public.outreach_activities', 'select') then
    raise exception 'authenticated read grants are missing';
  end if;
  if not exists (select 1 from pg_constraint where conrelid = 'public.outreach_records'::regclass and contype = 'u' and conkey = array[(select attnum from pg_attribute where attrelid = 'public.outreach_records'::regclass and attname = 'draft_id')]::smallint[]) then
    raise exception 'unique draft link constraint is missing';
  end if;
  if not exists (select 1 from pg_trigger where tgrelid = 'public.outreach_records'::regclass and tgname = 'rf_outreach_records_validate' and not tgisinternal) then
    raise exception 'outreach status and timestamp trigger is missing';
  end if;
  if not exists (select 1 from pg_trigger where tgrelid = 'public.outreach_records'::regclass and tgname = 'rf_outreach_records_activity' and not tgisinternal) then
    raise exception 'outreach activity trigger is missing';
  end if;
  raise notice 'PASS: Outreach Tracker tables, ownership policies, duplicate guard, and triggers are installed';
end $$;
rollback;
