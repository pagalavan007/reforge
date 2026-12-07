-- ============================================================================
-- ReachForge Set 7B: verification script for founder discovery.
--
-- Run AFTER all Set 7A migrations and 20261207170000_directory_founder_discovery.sql, in the Supabase SQL Editor
-- or with psql:
--     psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/discovery_verify.sql
-- Everything happens inside one transaction that is ROLLED BACK at the end, so it changes nothing.
-- Any failed check raises an exception and stops the script; a clean run prints a PASS notice per check.
-- The seed is identified by slug (never by total counts), so this keeps passing as the directory grows.
-- (The SQL Editor does not understand the psql meta-commands on the \ lines; delete those lines there.)
-- ============================================================================
\set ON_ERROR_STOP on
begin;

create function pg_temp.expect_fail(label text, sql text, expected text default null, as_role text default null)
returns void language plpgsql as $$
declare failed boolean := false; st text;
begin
  begin
    if as_role is not null then execute format('set local role %I', as_role); end if;
    execute sql;
  exception when others then
    failed := true; st := sqlstate;
  end;
  reset role;
  if not failed then raise exception 'FAIL (statement succeeded but should have failed): %', label; end if;
  if expected is not null and st <> expected then
    raise exception 'FAIL (SQLSTATE % but expected %): %', st, expected, label;
  end if;
  raise notice 'PASS  %  [%]', label, st;
end $$;

create function pg_temp.expect_ok(label text, sql text, as_role text default null)
returns void language plpgsql as $$
begin
  if as_role is not null then execute format('set local role %I', as_role); end if;
  execute sql;
  reset role;
  raise notice 'PASS  %', label;
exception when others then
  reset role;
  raise exception 'FAIL (unexpected error % : %): %', sqlstate, sqlerrm, label;
end $$;

create function pg_temp.expect_value(label text, sql text, expected text, as_role text default null)
returns void language plpgsql as $$
declare got text;
begin
  if as_role is not null then execute format('set local role %I', as_role); end if;
  execute sql into got;
  reset role;
  if got is distinct from expected then raise exception 'FAIL (got %, expected %): %', got, expected, label; end if;
  raise notice 'PASS  %  [%]', label, got;
exception when others then
  reset role;
  raise;
end $$;


-- 1. The read model exists and is locked down ----------------------------------------------------------
select pg_temp.expect_value('directory_founder_cards is a view that runs with the caller''s privileges (security_invoker)',
  $q$select (c.relkind = 'v' and coalesce('security_invoker=true' = any (c.reloptions), false))::text
       from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relname = 'directory_founder_cards'$q$, 'true');
select pg_temp.expect_value('no email, phone or mobile column on the view',
  $q$select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'directory_founder_cards'
       and (column_name ilike '%email%' or column_name ilike '%phone%' or column_name ilike '%mobile%')$q$, '0');
select pg_temp.expect_fail('anon cannot read the view', 'select * from public.directory_founder_cards', '42501', 'anon');
select pg_temp.expect_fail('anon cannot call the filter-options function', 'select * from public.directory_discovery_filter_options()', '42501', 'anon');
select pg_temp.expect_ok('authenticated can read the view', 'select count(*) from public.directory_founder_cards', 'authenticated');
select pg_temp.expect_ok('authenticated can call the filter-options function', 'select * from public.directory_discovery_filter_options()', 'authenticated');
select pg_temp.expect_fail('authenticated cannot write through the view',
  $q$insert into public.directory_founder_cards (startup_id, founder_id) values (gen_random_uuid(), gen_random_uuid())$q$, '42501', 'authenticated');
select pg_temp.expect_fail('authenticated cannot delete through the view', 'delete from public.directory_founder_cards', '42501', 'authenticated');


-- 2. Seeded founder/startup relationships come through correctly ---------------------------------------
select pg_temp.expect_value('the 6 seeded links appear as 6 cards (by slug pair)',
  $q$select count(*) from public.directory_founder_cards
      where (startup_slug, founder_slug) in (('razorpay', 'harshil-mathur'), ('razorpay', 'shashank-kumar'),
                                             ('zerodha', 'nithin-kamath'), ('zerodha', 'nikhil-kamath'),
                                             ('meesho', 'vidit-aatrey'), ('meesho', 'sanjeev-barnwal'))$q$, '6', 'authenticated');
select pg_temp.expect_value('Razorpay shows both of its founders',
  $q$select string_agg(founder_slug, ',' order by founder_slug) from public.directory_founder_cards where startup_slug = 'razorpay'$q$,
  'harshil-mathur,shashank-kumar', 'authenticated');
select pg_temp.expect_value('the role on a card is the role AT that startup',
  $q$select string_agg(role, ' | ' order by role) from public.directory_founder_cards where startup_slug = 'zerodha'$q$,
  'Co-founder & CFO | Founder, CEO', 'authenticated');
select pg_temp.expect_value('verification fields and sources come from each record (founder, link, startup)',
  $q$select (founder_verification_status = 'verified' and link_verification_status = 'verified' and startup_verification_status = 'verified'
             and cardinality(founder_source_urls) >= 1 and cardinality(link_source_urls) >= 1 and cardinality(startup_source_urls) >= 1)::text
       from public.directory_founder_cards where startup_slug = 'meesho' and founder_slug = 'vidit-aatrey'$q$, 'true', 'authenticated');
select pg_temp.expect_value('a missing optional field stays NULL (Razorpay founded_year)',
  $q$select (founded_year is null)::text from public.directory_founder_cards where startup_slug = 'razorpay' limit 1$q$, 'true', 'authenticated');


-- 3. Search over founder AND startup text ------------------------------------------------------------------
select pg_temp.expect_value('prefix search on a startup name finds its founders ("razor:*")',
  $q$select count(*) from public.directory_founder_cards where search_vector @@ to_tsquery('simple', 'razor:*') and startup_slug = 'razorpay'$q$, '2', 'authenticated');
select pg_temp.expect_value('search on a founder name finds that founder only ("vidit:*")',
  $q$select string_agg(founder_slug, ',') from public.directory_founder_cards where search_vector @@ to_tsquery('simple', 'vidit:*') and startup_slug = 'meesho'$q$, 'vidit-aatrey', 'authenticated');
select pg_temp.expect_value('search on a keyword from the startup finds the founders ("stockbroking:*")',
  $q$select count(*) from public.directory_founder_cards where search_vector @@ to_tsquery('simple', 'stockbroking:*') and startup_slug = 'zerodha'$q$, '2', 'authenticated');
select pg_temp.expect_value('search on a role finds the person ("cfo:*")',
  $q$select string_agg(founder_slug, ',') from public.directory_founder_cards where search_vector @@ to_tsquery('simple', 'cfo:*') and startup_slug = 'zerodha'$q$, 'nikhil-kamath', 'authenticated');
select pg_temp.expect_value('words are AND-ed ("nikhil:* & zerodha:*")',
  $q$select count(*) from public.directory_founder_cards where search_vector @@ to_tsquery('simple', 'nikhil:* & zerodha:*') and startup_slug in ('zerodha', 'razorpay')$q$, '1', 'authenticated');
select pg_temp.expect_value('search and a startup filter combine with AND',
  $q$select count(*) from public.directory_founder_cards c
      where c.search_vector @@ to_tsquery('simple', 'razor:*')
        and c.startup_city ilike (select city from public.directory_startups where slug = 'razorpay')
        and c.industry ilike (select industry from public.directory_startups where slug = 'razorpay')
        and c.startup_slug = 'razorpay'$q$, '2', 'authenticated');
select pg_temp.expect_value('a search that matches nothing returns no rows',
  $q$select count(*) from public.directory_founder_cards where search_vector @@ to_tsquery('simple', 'zzqxnothing:*')$q$, '0', 'authenticated');


-- 4. Founders at several startups, startups without founders, optional fields -------------------------------
select pg_temp.expect_ok('set up: a startup with only slug + name, a founder with only slug + name, and an unlinked startup',
  $q$insert into public.directory_startups (slug, name, industry) values ('t-linked', 'Linked Test Co', 'ZzzTestIndustry'), ('t-unlinked', 'Unlinked Test Co', 'ZzzUnlinkedIndustry');
     insert into public.directory_founders (slug, full_name) values ('t-person', 'Test Person');
     insert into public.directory_startup_founders (startup_id, founder_id)
       select s.id, f.id from public.directory_startups s, public.directory_founders f where s.slug = 't-linked' and f.slug = 't-person'$q$);
select pg_temp.expect_value('a card with every optional field missing still comes through, with NULLs',
  $q$select (role is null and startup_description is null and startup_website_url is null and founder_linkedin_url is null
             and startup_city is null and stage is null and founded_year is null
             and founder_verification_status = 'unverified' and link_verification_status = 'unverified'
             and startup_verification_status = 'unverified')::text
       from public.directory_founder_cards where startup_slug = 't-linked'$q$, 'true', 'authenticated');
select pg_temp.expect_ok('link the same founder to a second startup',
  $q$insert into public.directory_startup_founders (startup_id, founder_id, role)
     select s.id, f.id, 'Advisor' from public.directory_startups s, public.directory_founders f where s.slug = 'razorpay' and f.slug = 't-person'$q$);
select pg_temp.expect_value('a founder linked to two startups appears on two cards, each with its own role',
  $q$select string_agg(coalesce(role, 'none') || '@' || startup_slug, ',' order by startup_slug) from public.directory_founder_cards where founder_slug = 't-person'$q$,
  'Advisor@razorpay,none@t-linked', 'authenticated');
select pg_temp.expect_value('a startup with no founder link has no card',
  $q$select count(*) from public.directory_founder_cards where startup_slug = 't-unlinked'$q$, '0', 'authenticated');
select pg_temp.expect_value('the founder bio is not exposed on the view (searchable, not returned)',
  $q$select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'directory_founder_cards' and column_name in ('bio', 'founder_bio')$q$, '0');


-- 5. Filter options ----------------------------------------------------------------------------------------------
select pg_temp.expect_value('filter options include values of startups that have a founder',
  $q$select count(*) from public.directory_discovery_filter_options() where kind = 'industry' and value = 'ZzzTestIndustry'$q$, '1', 'authenticated');
select pg_temp.expect_value('filter options leave out values that only belong to a startup with no founder',
  $q$select count(*) from public.directory_discovery_filter_options() where value = 'ZzzUnlinkedIndustry'$q$, '0', 'authenticated');
select pg_temp.expect_value('filter options only use the four known kinds',
  $q$select count(*) from public.directory_discovery_filter_options() where kind not in ('industry', 'state', 'city', 'stage')$q$, '0', 'authenticated');
select pg_temp.expect_value('filter options list each value once',
  $q$select (count(*) = count(distinct (kind, lower(value))))::text from public.directory_discovery_filter_options()$q$, 'true', 'authenticated');


-- 6. Row Level Security still decides what is visible ------------------------------------------------------------
-- The view is security_invoker: if the base-table policy is gone, the view returns nothing for that role.
select pg_temp.expect_value('precondition: the startups read policy exists before it is dropped',
  $q$select count(*) from pg_policies where schemaname = 'public' and tablename = 'directory_startups' and policyname = 'rf_directory_startups_read'$q$, '1');
drop policy "rf_directory_startups_read" on public.directory_startups;
select pg_temp.expect_value('without the base-table SELECT policy the view shows nothing (the view adds no access of its own)',
  $q$select count(*) from public.directory_founder_cards$q$, '0', 'authenticated');

rollback;
\echo
\echo 'All discovery checks passed. Nothing was changed (transaction rolled back).'
