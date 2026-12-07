-- ============================================================================
-- ReachForge Set 7A: verification script for the startup/founder directory.
--
-- Run AFTER the Set 7A migrations (directory tables, seed, and the Meesho source correction), in the Supabase SQL Editor or with psql:
--     psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/directory_verify.sql
-- Everything happens inside one transaction that is ROLLED BACK at the end, so it changes nothing.
-- Any failed check raises an exception and stops the script; a clean run prints a PASS notice per check.
-- It expects the seed from 20261207150000_seed_indian_startups.sql to be present.
-- (The SQL Editor does not understand the psql meta-commands on the \ lines; delete those lines there.)
-- ============================================================================
\set ON_ERROR_STOP on
begin;

-- Helpers -------------------------------------------------------------------
-- Runs `sql`, optionally as another database role, and requires it to FAIL (with `expected` SQLSTATE if given).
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

-- Runs `sql` (optionally as another role) and requires it to succeed.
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

-- Runs a statement and requires it to affect exactly `n` rows.
create function pg_temp.expect_rows(label text, sql text, n bigint, as_role text default null)
returns void language plpgsql as $$
declare rc bigint;
begin
  if as_role is not null then execute format('set local role %I', as_role); end if;
  execute sql;
  get diagnostics rc = row_count;
  reset role;
  if rc <> n then raise exception 'FAIL (% rows affected, expected %): %', rc, n, label; end if;
  raise notice 'PASS  %  [% rows]', label, rc;
exception when others then
  reset role;
  raise;
end $$;

-- Requires a query that returns one value to equal `expected` (compared as text).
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


-- 1. Seed shape and relationships --------------------------------------------
-- The seed is identified by its slugs (and slug pairs for links), never by total table counts, so the checks
-- keep passing after more startups, founders or links are added to the directory later.
select pg_temp.expect_value('3 seeded startups are present (by slug)',
  $q$select count(*) from public.directory_startups where slug in ('razorpay', 'zerodha', 'meesho')$q$, '3');
select pg_temp.expect_value('6 seeded founders are present (by slug)',
  $q$select count(*) from public.directory_founders
     where slug in ('harshil-mathur', 'shashank-kumar', 'nithin-kamath', 'nikhil-kamath', 'vidit-aatrey', 'sanjeev-barnwal')$q$, '6');
select pg_temp.expect_value('6 seeded links are present (by startup/founder slug pair)',
  $q$select count(*) from public.directory_startup_founders l
     join public.directory_startups s on s.id = l.startup_id
     join public.directory_founders f on f.id = l.founder_id
     where (s.slug, f.slug) in (('razorpay', 'harshil-mathur'), ('razorpay', 'shashank-kumar'),
                                ('zerodha', 'nithin-kamath'), ('zerodha', 'nikhil-kamath'),
                                ('meesho', 'vidit-aatrey'), ('meesho', 'sanjeev-barnwal'))$q$, '6');
select pg_temp.expect_value('Razorpay has 2 founders via the link table',
  $q$select count(*) from public.directory_startup_founders l join public.directory_startups s on s.id = l.startup_id where s.slug = 'razorpay'$q$, '2');
select pg_temp.expect_value('Zerodha founder roles',
  $q$select string_agg(l.role, ' | ' order by l.role) from public.directory_startup_founders l
     join public.directory_startups s on s.id = l.startup_id where s.slug = 'zerodha'$q$,
  'Co-founder & CFO | Founder, CEO');
select pg_temp.expect_value('every seeded row is verified WITH a date and at least one source URL',
  $q$select (
       (select count(*) from public.directory_startups         where slug in ('razorpay', 'zerodha', 'meesho') and verification_status = 'verified' and last_verified_at is not null and cardinality(source_urls) >= 1)
     + (select count(*) from public.directory_founders         where slug in ('harshil-mathur', 'shashank-kumar', 'nithin-kamath', 'nikhil-kamath', 'vidit-aatrey', 'sanjeev-barnwal') and verification_status = 'verified' and last_verified_at is not null and cardinality(source_urls) >= 1)
     + (select count(*) from public.directory_startup_founders l join public.directory_startups s on s.id = l.startup_id join public.directory_founders f on f.id = l.founder_id
          where (s.slug, f.slug) in (('razorpay', 'harshil-mathur'), ('razorpay', 'shashank-kumar'), ('zerodha', 'nithin-kamath'), ('zerodha', 'nikhil-kamath'), ('meesho', 'vidit-aatrey'), ('meesho', 'sanjeev-barnwal'))
            and l.verification_status = 'verified' and l.last_verified_at is not null and cardinality(l.source_urls) >= 1))$q$, '15');
select pg_temp.expect_value('missing facts stay NULL, not guessed (Razorpay founded_year and stage)',
  $q$select (founded_year is null and stage is null)::text from public.directory_startups where slug = 'razorpay'$q$, 'true');
select pg_temp.expect_value('no seeded text contains an @ (no email addresses)',
  $q$select (
       (select count(*) from public.directory_startups s where s.slug in ('razorpay', 'zerodha', 'meesho') and to_jsonb(s)::text like '%@%')
     + (select count(*) from public.directory_founders f where f.slug in ('harshil-mathur', 'shashank-kumar', 'nithin-kamath', 'nikhil-kamath', 'vidit-aatrey', 'sanjeev-barnwal') and to_jsonb(f)::text like '%@%')
     + (select count(*) from public.directory_startup_founders l join public.directory_startups s on s.id = l.startup_id join public.directory_founders f on f.id = l.founder_id
          where (s.slug, f.slug) in (('razorpay', 'harshil-mathur'), ('razorpay', 'shashank-kumar'), ('zerodha', 'nithin-kamath'), ('zerodha', 'nikhil-kamath'), ('meesho', 'vidit-aatrey'), ('meesho', 'sanjeev-barnwal'))
            and to_jsonb(l)::text like '%@%'))$q$, '0');
select pg_temp.expect_value('no email or phone columns exist on any directory table',
  $q$select count(*) from information_schema.columns where table_schema = 'public'
       and table_name in ('directory_startups', 'directory_founders', 'directory_startup_founders')
       and (column_name ilike '%email%' or column_name ilike '%phone%' or column_name ilike '%mobile%')$q$, '0');
select pg_temp.expect_value('generated keys are populated (Razorpay)',
  $q$select (name_key = 'razorpay' and website_domain = 'razorpay.com')::text from public.directory_startups where slug = 'razorpay'$q$, 'true');
select pg_temp.expect_value('LinkedIn key ignores host variant (Vidit)',
  $q$select linkedin_key from public.directory_founders where slug = 'vidit-aatrey'$q$, 'in/vidit-aatrey-a3639120');
select pg_temp.expect_value('Meesho website is www.meesho.com and is sourced from the company filing, not a third party',
  $q$select (website_url = 'https://www.meesho.com'
             and field_sources -> 'website_url' = '["https://nsearchives.nseindia.com/corporate/MEESHO_10022026142953_MLInvestormeet10022026.pdf"]'::jsonb
             and source_urls @> array['https://nsearchives.nseindia.com/corporate/MEESHO_10022026142953_MLInvestormeet10022026.pdf']
             and verification_status = 'verified')::text
       from public.directory_startups where slug = 'meesho'$q$, 'true');


-- 2. Missing optional fields ----------------------------------------------------
select pg_temp.expect_ok('startup with only slug + name',
  $q$insert into public.directory_startups (slug, name) values ('t-minimal', 'Tiny Test Co')$q$);
select pg_temp.expect_value('minimal startup defaults to unverified, country India, empty arrays',
  $q$select (verification_status = 'unverified' and country = 'India' and last_verified_at is null
             and cardinality(source_urls) = 0 and field_sources = '{}'::jsonb
             and website_domain is null and description is null)::text
       from public.directory_startups where slug = 't-minimal'$q$, 'true');
select pg_temp.expect_ok('founder with only slug + name',
  $q$insert into public.directory_founders (slug, full_name) values ('t-minimal-founder', 'Test Person')$q$);
select pg_temp.expect_ok('link with no role',
  $q$insert into public.directory_startup_founders (startup_id, founder_id)
     select s.id, f.id from public.directory_startups s, public.directory_founders f
     where s.slug = 't-minimal' and f.slug = 't-minimal-founder'$q$);


-- 3. Duplicate prevention --------------------------------------------------------
select pg_temp.expect_fail('duplicate startup slug',
  $q$insert into public.directory_startups (slug, name) values ('razorpay', 'Something Else')$q$, '23505');
select pg_temp.expect_fail('duplicate website domain (www and path variants count as the same site)',
  $q$insert into public.directory_startups (slug, name, website_url) values ('rzp-two', 'Totally Different Name', 'https://www.RAZORPAY.com/pricing')$q$, '23505');
select pg_temp.expect_fail('duplicate normalised name in the same city (punctuation and case ignored)',
  $q$insert into public.directory_startups (slug, name, city) values ('rzp-three', 'RAZOR-pay!!', 'bengaluru')$q$, '23505');
select pg_temp.expect_ok('same name in a DIFFERENT city is allowed',
  $q$insert into public.directory_startups (slug, name, city) values ('razorpay-pune', 'Razorpay', 'Pune')$q$);
select pg_temp.expect_fail('duplicate founder slug',
  $q$insert into public.directory_founders (slug, full_name) values ('vidit-aatrey', 'Another Person')$q$, '23505');
select pg_temp.expect_fail('duplicate founder LinkedIn profile (different host, trailing slash, query string)',
  $q$insert into public.directory_founders (slug, full_name, linkedin_url)
     values ('vidit-copy', 'Vidit A', 'https://www.linkedin.com/in/Vidit-Aatrey-A3639120/?trk=x')$q$, '23505');
select pg_temp.expect_ok('two different people may share a name (different slugs)',
  $q$insert into public.directory_founders (slug, full_name) values ('harshil-mathur-2', 'Harshil Mathur')$q$);
select pg_temp.expect_fail('duplicate startup-founder link',
  $q$insert into public.directory_startup_founders (startup_id, founder_id)
     select s.id, f.id from public.directory_startups s, public.directory_founders f
     where s.slug = 'razorpay' and f.slug = 'harshil-mathur'$q$, '23505');


-- 4. Constraints --------------------------------------------------------------------
select pg_temp.expect_fail('bad slug',               $q$insert into public.directory_startups (slug, name) values ('Bad Slug', 'x1')$q$, '23514');
select pg_temp.expect_fail('blank name',             $q$insert into public.directory_startups (slug, name) values ('blank-name', '   ')$q$, '23514');
select pg_temp.expect_fail('website must be http(s)', $q$insert into public.directory_startups (slug, name, website_url) values ('bad-web', 'Bad Web', 'javascript:alert(1)')$q$, '23514');
select pg_temp.expect_fail('website may not contain spaces', $q$insert into public.directory_startups (slug, name, website_url) values ('bad-web2', 'Bad Web2', 'https://exa mple.com')$q$, '23514');
select pg_temp.expect_fail('email-shaped text in description', $q$insert into public.directory_startups (slug, name, description) values ('mail-desc', 'Mail Desc', 'Write to founder@example.com')$q$, '23514');
select pg_temp.expect_fail('email-shaped text in founder bio',  $q$insert into public.directory_founders (slug, full_name, bio) values ('mail-bio', 'Mail Bio', 'reach me: a.b@corp.in')$q$, '23514');
select pg_temp.expect_fail('stage must be from the closed list', $q$insert into public.directory_startups (slug, name, stage) values ('bad-stage', 'Bad Stage', 'Series Z')$q$, '23514');
select pg_temp.expect_fail('country must be India',  $q$insert into public.directory_startups (slug, name, country) values ('bad-country', 'Bad Country', 'USA')$q$, '23514');
select pg_temp.expect_fail('founded_year out of range', $q$insert into public.directory_startups (slug, name, founded_year) values ('bad-year', 'Bad Year', 1500)$q$, '23514');
select pg_temp.expect_fail('startup LinkedIn must be a company page', $q$insert into public.directory_startups (slug, name, linkedin_url) values ('bad-li', 'Bad Li', 'https://www.linkedin.com/in/someone')$q$, '23514');
select pg_temp.expect_fail('founder LinkedIn must be a personal profile', $q$insert into public.directory_founders (slug, full_name, linkedin_url) values ('bad-li-f', 'Bad Li F', 'https://www.linkedin.com/company/acme')$q$, '23514');
select pg_temp.expect_fail('source URLs must be http(s)', $q$insert into public.directory_startups (slug, name, source_urls) values ('bad-src', 'Bad Src', array['not-a-url'])$q$, '23514');
select pg_temp.expect_fail('verified needs a verification date', $q$insert into public.directory_startups (slug, name, verification_status, source_urls) values ('v-nodate', 'V No Date', 'verified', array['https://example.com/a'])$q$, '23514');
select pg_temp.expect_fail('verified needs a source URL', $q$insert into public.directory_startups (slug, name, verification_status, last_verified_at) values ('v-nosrc', 'V No Src', 'verified', now())$q$, '23514');
select pg_temp.expect_fail('founder verified needs evidence', $q$insert into public.directory_founders (slug, full_name, verification_status) values ('v-nof', 'V No Evidence', 'verified')$q$, '23514');
select pg_temp.expect_fail('link verified needs evidence', $q$update public.directory_startup_founders set verification_status = 'verified', last_verified_at = null, source_urls = '{}'
  where startup_id = (select id from public.directory_startups where slug = 't-minimal')$q$, '23514');
select pg_temp.expect_fail('unknown verification status', $q$insert into public.directory_startups (slug, name, verification_status) values ('bad-status', 'Bad Status', 'maybe')$q$, '23514');
select pg_temp.expect_fail('field_sources must be an object', $q$insert into public.directory_startups (slug, name, field_sources) values ('fs-array', 'Fs Array', '[]'::jsonb)$q$, '23514');
select pg_temp.expect_fail('field_sources values must be URL arrays', $q$insert into public.directory_startups (slug, name, field_sources) values ('fs-string', 'Fs String', '{"city": "https://example.com"}'::jsonb)$q$, '23514');
select pg_temp.expect_fail('field_sources keys must look like column names', $q$insert into public.directory_startups (slug, name, field_sources) values ('fs-key', 'Fs Key', '{"Bad Key": ["https://example.com"]}'::jsonb)$q$, '23514');
select pg_temp.expect_fail('field_sources URLs must be valid', $q$insert into public.directory_startups (slug, name, field_sources) values ('fs-url', 'Fs Url', '{"city": ["https://example.com", "nope"]}'::jsonb)$q$, '23514');
select pg_temp.expect_ok('well-formed field_sources accepted', $q$insert into public.directory_startups (slug, name, field_sources) values ('fs-ok', 'Fs Ok', '{"city": ["https://example.com/a"]}'::jsonb)$q$);
select pg_temp.expect_fail('founder name too short', $q$insert into public.directory_founders (slug, full_name) values ('short-name', 'A')$q$, '23514');


-- 5. Relationships --------------------------------------------------------------------
select pg_temp.expect_fail('link to a startup that does not exist (FK)',
  $q$insert into public.directory_startup_founders (startup_id, founder_id)
     select gen_random_uuid(), id from public.directory_founders where slug = 'vidit-aatrey'$q$, '23503');
select pg_temp.expect_fail('link to a founder that does not exist (FK)',
  $q$insert into public.directory_startup_founders (startup_id, founder_id)
     select id, gen_random_uuid() from public.directory_startups where slug = 'meesho'$q$, '23503');
select pg_temp.expect_ok('one founder can be linked to several startups',
  $q$insert into public.directory_startup_founders (startup_id, founder_id, role)
     select s.id, f.id, 'Advisor' from public.directory_startups s, public.directory_founders f
     where s.slug = 'razorpay-pune' and f.slug = 'nikhil-kamath'$q$);
select pg_temp.expect_value('Nikhil Kamath is now linked to 2 startups',
  $q$select count(*) from public.directory_startup_founders l
     join public.directory_founders f on f.id = l.founder_id
     join public.directory_startups s on s.id = l.startup_id
     where f.slug = 'nikhil-kamath' and s.slug in ('zerodha', 'razorpay-pune')$q$, '2');
select pg_temp.expect_ok('deleting a founder removes only their links (cascade)',
  $q$delete from public.directory_founders where slug = 't-minimal-founder'$q$);
select pg_temp.expect_value('cascade removed the minimal link',
  $q$select count(*) from public.directory_startup_founders l join public.directory_startups s on s.id = l.startup_id where s.slug = 't-minimal'$q$, '0');
select pg_temp.expect_ok('deleting a startup removes its links but not the founders',
  $q$delete from public.directory_startups where slug = 'razorpay-pune'$q$);
select pg_temp.expect_value('founder Nikhil still exists after the startup delete',
  $q$select count(*) from public.directory_founders where slug = 'nikhil-kamath'$q$, '1');


-- 6. Timestamps and immutable columns ---------------------------------------------------
select pg_temp.expect_ok('update runs',
  $q$update public.directory_startups set description = description, id = gen_random_uuid(), created_at = '2000-01-01' where slug = 'zerodha'$q$);
select pg_temp.expect_value('updated_at moved, created_at and id were protected',
  $q$select (updated_at > created_at and created_at > '2020-01-01' and id is not null)::text from public.directory_startups where slug = 'zerodha'$q$, 'true');


-- 7. Search and indexes -------------------------------------------------------------------
select pg_temp.expect_value('full-text search finds Razorpay for "payments"',
  $q$select string_agg(slug, ',' order by slug) from public.directory_startups where search_vector @@ websearch_to_tsquery('simple', 'payments')$q$, 'razorpay');
select pg_temp.expect_value('full-text search by sub-industry finds Zerodha',
  $q$select string_agg(slug, ',') from public.directory_startups where search_vector @@ websearch_to_tsquery('simple', 'stockbroking')$q$, 'zerodha');
select pg_temp.expect_value('full-text search by city finds all three seeded startups',
  $q$select count(*) from public.directory_startups where search_vector @@ websearch_to_tsquery('simple', 'bengaluru') and slug in ('razorpay', 'zerodha', 'meesho')$q$, '3');
select pg_temp.expect_value('founder bio search finds Harshil for "schlumberger"',
  $q$select string_agg(slug, ',') from public.directory_founders where search_vector @@ websearch_to_tsquery('simple', 'schlumberger') and slug = 'harshil-mathur'$q$, 'harshil-mathur');
select pg_temp.expect_value('all expected indexes exist',
  $q$select count(*) from pg_indexes where schemaname = 'public' and indexname in (
       'directory_startups_slug_key', 'directory_startups_website_domain_key', 'directory_startups_name_city_key',
       'directory_startups_search_idx', 'directory_startups_industry_idx', 'directory_startups_location_idx',
       'directory_startups_stage_idx', 'directory_startups_status_idx', 'directory_startups_year_idx',
       'directory_founders_slug_key', 'directory_founders_linkedin_key_key', 'directory_founders_search_idx',
       'directory_founders_name_key_idx', 'directory_founders_location_idx', 'directory_founders_status_idx',
       'directory_startup_founders_founder_idx')$q$, '16');
select pg_temp.expect_value('search indexes are GIN',
  $q$select count(*) from pg_indexes where schemaname = 'public' and indexname in ('directory_startups_search_idx', 'directory_founders_search_idx') and indexdef ilike '%using gin%'$q$, '2');


-- 8. Row Level Security and privileges ---------------------------------------------------------
select pg_temp.expect_value('RLS enabled on all three tables',
  $q$select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relname in ('directory_startups', 'directory_founders', 'directory_startup_founders') and c.relrowsecurity$q$, '3');
select pg_temp.expect_value('exactly three policies, all SELECT, all for authenticated',
  $q$select (count(*) = 3 and bool_and(cmd = 'SELECT') and bool_and(roles = '{authenticated}'))::text
       from pg_policies where schemaname = 'public' and tablename in ('directory_startups', 'directory_founders', 'directory_startup_founders')$q$, 'true');
select pg_temp.expect_value('authenticated can read startups (RLS lets reads through)',
  'select count(*) from public.directory_startups where slug in (''razorpay'', ''zerodha'', ''meesho'')', '3', 'authenticated');
select pg_temp.expect_value('authenticated can read founders',
  'select count(*) from public.directory_founders where slug in (''harshil-mathur'', ''shashank-kumar'', ''nithin-kamath'', ''nikhil-kamath'', ''vidit-aatrey'', ''sanjeev-barnwal'')', '6', 'authenticated');
select pg_temp.expect_value('authenticated can read the seeded links (by slug pair)',
  $q$select count(*) from public.directory_startup_founders l
     join public.directory_startups s on s.id = l.startup_id
     join public.directory_founders f on f.id = l.founder_id
     where (s.slug, f.slug) in (('razorpay', 'harshil-mathur'), ('razorpay', 'shashank-kumar'),
                                ('zerodha', 'nithin-kamath'), ('zerodha', 'nikhil-kamath'),
                                ('meesho', 'vidit-aatrey'), ('meesho', 'sanjeev-barnwal'))$q$, '6', 'authenticated');
select pg_temp.expect_fail('anon cannot read startups',  'select * from public.directory_startups',  '42501', 'anon');
select pg_temp.expect_fail('anon cannot read founders',  'select * from public.directory_founders',  '42501', 'anon');
select pg_temp.expect_fail('authenticated cannot insert a startup', $q$insert into public.directory_startups (slug, name) values ('hack', 'Hack')$q$, '42501', 'authenticated');
select pg_temp.expect_fail('authenticated cannot update a startup', $q$update public.directory_startups set name = 'Hacked'$q$, '42501', 'authenticated');
select pg_temp.expect_fail('authenticated cannot delete a startup', 'delete from public.directory_startups', '42501', 'authenticated');
select pg_temp.expect_fail('authenticated cannot insert a founder', $q$insert into public.directory_founders (slug, full_name) values ('hack-f', 'Hack Founder')$q$, '42501', 'authenticated');
select pg_temp.expect_fail('authenticated cannot modify links', 'delete from public.directory_startup_founders', '42501', 'authenticated');
select pg_temp.expect_ok('service role (server-side only) can write', $q$insert into public.directory_startups (slug, name) values ('svc-test', 'Service Test')$q$, 'service_role');
select pg_temp.expect_ok('service role can delete', $q$delete from public.directory_startups where slug = 'svc-test'$q$, 'service_role');

-- Defence in depth: even if someone later granted write privileges by mistake, RLS (no write policy) still blocks.
grant insert, update, delete on public.directory_startups to authenticated;
select pg_temp.expect_fail('RLS alone blocks INSERT even with the privilege', $q$insert into public.directory_startups (slug, name) values ('hack2', 'Hack 2')$q$, '42501', 'authenticated');
select pg_temp.expect_rows('RLS alone makes UPDATE touch 0 rows', $q$update public.directory_startups set name = 'Hacked'$q$, 0, 'authenticated');
select pg_temp.expect_rows('RLS alone makes DELETE touch 0 rows', 'delete from public.directory_startups', 0, 'authenticated');

rollback;
\echo
\echo 'All directory checks passed. Nothing was changed (transaction rolled back).'
