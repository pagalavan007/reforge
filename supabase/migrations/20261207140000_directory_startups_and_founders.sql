-- ============================================================================
-- ReachForge Set 7A: curated directory of Indian startups and their founders.
--
-- Safe to run more than once (create-if-missing / replace). Run it in the Supabase Dashboard
-- (SQL Editor) or with `supabase db push`. It contains no secrets.
--
-- Naming: the tables use a `directory_` prefix on purpose. The dashboard (Set 6C) already expects a
-- PER-USER `public.founders` table (it filters on user_id) and `public.outreach_emails`. This dataset is
-- shared, curated reference data, so it must not take those names.
--
-- What it sets up
--   1. public.directory_startups          one row per startup
--   2. public.directory_founders          one row per person (a person can found several startups)
--   3. public.directory_startup_founders  many-to-many link, holding the role at that startup
--   4. Data-quality rules                 closed lists, URL/email guards, "verified needs evidence"
--   5. Duplicate guards                   unique slug, unique website domain, unique name+city,
--                                         unique LinkedIn profile (all on normalised, generated keys)
--   6. Search + filter indexes            full-text (GIN) plus btree on the common filters
--   7. Row Level Security                 authenticated users can READ only. No insert/update/delete
--                                         policy exists, and no table privilege is granted for writes.
--                                         Writes come from migrations or a server-side service-role process.
--
-- There is deliberately NO email column anywhere. Guessed or inferred addresses must never be stored here.
-- ============================================================================


-- ---------------------------------------------------------------------------
-- 1. Helper functions (pure checks, used by CHECK constraints)
-- ---------------------------------------------------------------------------

-- Every entry is an http(s) URL without whitespace, at most 500 characters; at most `max_items` entries.
create or replace function public.rf_urls_ok(arr text[], max_items integer)
returns boolean
language sql
immutable
parallel safe
set search_path = ''
as $$
  select arr is not null
     and coalesce(cardinality(arr), 0) <= max_items
     and not exists (
       select 1 from unnest(arr) as u
       where u is null or char_length(u) > 500 or u !~* '^https?://[^[:space:]]+$'
     )
$$;

-- field_sources looks like {"founded_year": ["https://..."], "city": ["https://...", "https://..."]}:
-- a JSON object whose keys are column-style names and whose values are 1 to 10 http(s) URLs each.
create or replace function public.rf_field_sources_ok(j jsonb)
returns boolean
language sql
immutable
parallel safe
set search_path = ''
as $$
  select j is not null
     and jsonb_typeof(j) = 'object'
     and not exists (
       select 1
       from jsonb_each(j) as e(k, v)
       where e.k !~ '^[a-z][a-z0-9_]*$'
          or case
               when jsonb_typeof(e.v) = 'array' then
                 jsonb_array_length(e.v) not between 1 and 10
                 or exists (
                   select 1 from jsonb_array_elements(e.v) as a(x)
                   where jsonb_typeof(a.x) <> 'string'
                      or char_length(a.x #>> '{}') > 500
                      or (a.x #>> '{}') !~* '^https?://[^[:space:]]+$'
                 )
               else true
             end
     )
$$;

-- Free text must not contain something shaped like an email address.
create or replace function public.rf_no_email(t text)
returns boolean
language sql
immutable
parallel safe
set search_path = ''
as $$
  select t is null or t !~ '[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+'
$$;

-- Keeps id/created_at fixed and stamps updated_at on every update.
create or replace function public.rf_directory_before_write()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  if tg_op = 'UPDATE' then
    new.created_at := old.created_at;
    if tg_table_name <> 'directory_startup_founders' then
      new.id := old.id;
    end if;
  end if;
  return new;
end
$$;


-- ---------------------------------------------------------------------------
-- 2. directory_startups
-- ---------------------------------------------------------------------------
create table if not exists public.directory_startups (
  id                   uuid primary key default gen_random_uuid(),
  slug                 text not null,
  name                 text not null,
  description          text,
  website_url          text,
  linkedin_url         text,
  other_profile_urls   text[] not null default '{}',
  industry             text,
  sub_industry         text,
  city                 text,
  state                text,
  country              text not null default 'India',
  founded_year         smallint,
  stage                text,
  source_urls          text[] not null default '{}',
  field_sources        jsonb not null default '{}'::jsonb,
  verification_status  text not null default 'unverified',
  last_verified_at     timestamptz,
  notes                text,

  -- Derived keys (never written by hand): they power duplicate detection and search.
  name_key             text generated always as (lower(regexp_replace(name, '[^[:alnum:]]+', '', 'g'))) stored,
  website_domain       text generated always as (
                         regexp_replace(lower(substring(website_url from '^https?://([^/?#:]+)')), '^www[.]', '')
                       ) stored,
  search_vector        tsvector generated always as (
                         setweight(to_tsvector('simple'::regconfig, coalesce(name, '')), 'A')
                         || setweight(to_tsvector('simple'::regconfig,
                              coalesce(industry, '') || ' ' || coalesce(sub_industry, '') || ' ' ||
                              coalesce(city, '') || ' ' || coalesce(state, '')), 'B')
                         || setweight(to_tsvector('simple'::regconfig, coalesce(description, '')), 'C')
                       ) stored,

  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),

  constraint directory_startups_slug_format   check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) between 2 and 80),
  constraint directory_startups_name_len      check (char_length(btrim(name)) between 1 and 120),
  constraint directory_startups_description   check (description is null or (char_length(btrim(description)) between 1 and 1000 and public.rf_no_email(description))),
  constraint directory_startups_website       check (website_url is null or (char_length(website_url) <= 300 and website_url ~* '^https?://[^[:space:]]+$')),
  constraint directory_startups_linkedin      check (linkedin_url is null or (char_length(linkedin_url) <= 300 and linkedin_url ~* '^https?://([a-z0-9-]+[.])*linkedin[.]com/(company|school|showcase)/[^[:space:]]+$')),
  constraint directory_startups_profiles      check (public.rf_urls_ok(other_profile_urls, 10)),
  constraint directory_startups_industry_len  check (industry is null or char_length(btrim(industry)) between 2 and 80),
  constraint directory_startups_subind_len    check (sub_industry is null or char_length(btrim(sub_industry)) between 2 and 80),
  constraint directory_startups_city_len      check (city is null or char_length(btrim(city)) between 2 and 80),
  constraint directory_startups_state_len     check (state is null or char_length(btrim(state)) between 2 and 80),
  constraint directory_startups_country       check (country = 'India'),
  constraint directory_startups_year_range    check (founded_year is null or founded_year between 1900 and 2100),
  -- Same wording as the onboarding preferences, plus the states a startup can also be in.
  constraint directory_startups_stage_list    check (stage is null or stage in
    ('Pre-seed', 'Seed', 'Series A', 'Series B and later', 'Bootstrapped', 'Public', 'Acquired')),
  constraint directory_startups_sources       check (public.rf_urls_ok(source_urls, 20)),
  constraint directory_startups_field_sources check (public.rf_field_sources_ok(field_sources)),
  constraint directory_startups_status_list   check (verification_status in ('unverified', 'verified', 'needs_review')),
  -- "Verified" is only allowed with evidence: a verification date and at least one source URL.
  constraint directory_startups_verified_has_evidence check (
    verification_status <> 'verified' or (last_verified_at is not null and cardinality(source_urls) >= 1)),
  constraint directory_startups_notes_len     check (notes is null or (char_length(notes) <= 600 and public.rf_no_email(notes)))
);

comment on table  public.directory_startups is 'Curated, shared directory of Indian startups. Read-only for signed-in users; written only by migrations or the server-side service role.';
comment on column public.directory_startups.verification_status is 'unverified (default), verified (needs last_verified_at and a source URL) or needs_review. Never set to verified without checking a source.';
comment on column public.directory_startups.field_sources is 'Per-field evidence: {"column_name": ["https://source", ...]}. A field with no entry here has no recorded source.';
comment on column public.directory_startups.notes is 'Curator note on gaps or judgement calls (for example why founded_year is empty).';
comment on column public.directory_startups.name_key is 'Generated: lower-cased name with everything but letters and digits removed. Used for duplicate detection.';
comment on column public.directory_startups.website_domain is 'Generated: host of website_url without www. Used for duplicate detection.';

-- Duplicate guards.
create unique index if not exists directory_startups_slug_key
  on public.directory_startups (slug);
create unique index if not exists directory_startups_website_domain_key
  on public.directory_startups (website_domain) where website_domain is not null;
create unique index if not exists directory_startups_name_city_key
  on public.directory_startups (name_key, coalesce(lower(city), ''));

-- Search and filter indexes.
create index if not exists directory_startups_search_idx   on public.directory_startups using gin (search_vector);
create index if not exists directory_startups_industry_idx on public.directory_startups (industry, sub_industry);
create index if not exists directory_startups_location_idx on public.directory_startups (state, city);
create index if not exists directory_startups_stage_idx    on public.directory_startups (stage);
create index if not exists directory_startups_status_idx   on public.directory_startups (verification_status);
create index if not exists directory_startups_year_idx     on public.directory_startups (founded_year);

drop trigger if exists rf_directory_startups_before_write on public.directory_startups;
create trigger rf_directory_startups_before_write
  before insert or update on public.directory_startups
  for each row execute function public.rf_directory_before_write();


-- ---------------------------------------------------------------------------
-- 3. directory_founders
-- ---------------------------------------------------------------------------
create table if not exists public.directory_founders (
  id                   uuid primary key default gen_random_uuid(),
  slug                 text not null,
  full_name            text not null,
  bio                  text,
  linkedin_url         text,
  other_profile_urls   text[] not null default '{}',
  city                 text,
  state                text,
  country              text,
  source_urls          text[] not null default '{}',
  field_sources        jsonb not null default '{}'::jsonb,
  verification_status  text not null default 'unverified',
  last_verified_at     timestamptz,

  name_key             text generated always as (lower(regexp_replace(full_name, '[^[:alnum:]]+', '', 'g'))) stored,
  linkedin_key         text generated always as (
                         lower(rtrim(regexp_replace(
                           regexp_replace(linkedin_url, '^https?://([a-z0-9-]+[.])*linkedin[.]com/', '', 'i'),
                           '[?#].*$', ''), '/'))
                       ) stored,
  search_vector        tsvector generated always as (
                         setweight(to_tsvector('simple'::regconfig, coalesce(full_name, '')), 'A')
                         || setweight(to_tsvector('simple'::regconfig,
                              coalesce(city, '') || ' ' || coalesce(state, '') || ' ' || coalesce(country, '')), 'B')
                         || setweight(to_tsvector('simple'::regconfig, coalesce(bio, '')), 'C')
                       ) stored,

  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),

  constraint directory_founders_slug_format   check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) between 2 and 80),
  constraint directory_founders_name_len      check (char_length(btrim(full_name)) between 2 and 120),
  constraint directory_founders_bio           check (bio is null or (char_length(btrim(bio)) between 1 and 1500 and public.rf_no_email(bio))),
  constraint directory_founders_linkedin      check (linkedin_url is null or (char_length(linkedin_url) <= 300 and linkedin_url ~* '^https?://([a-z0-9-]+[.])*linkedin[.]com/in/[^[:space:]]+$')),
  constraint directory_founders_profiles      check (public.rf_urls_ok(other_profile_urls, 10)),
  constraint directory_founders_city_len      check (city is null or char_length(btrim(city)) between 2 and 80),
  constraint directory_founders_state_len     check (state is null or char_length(btrim(state)) between 2 and 80),
  constraint directory_founders_country_len   check (country is null or char_length(btrim(country)) between 2 and 80),
  constraint directory_founders_sources       check (public.rf_urls_ok(source_urls, 20)),
  constraint directory_founders_field_sources check (public.rf_field_sources_ok(field_sources)),
  constraint directory_founders_status_list   check (verification_status in ('unverified', 'verified', 'needs_review')),
  constraint directory_founders_verified_has_evidence check (
    verification_status <> 'verified' or (last_verified_at is not null and cardinality(source_urls) >= 1))
);

comment on table  public.directory_founders is 'Curated, shared directory of publicly documented founders. No email or phone columns exist on purpose. Read-only for signed-in users.';
comment on column public.directory_founders.field_sources is 'Per-field evidence: {"column_name": ["https://source", ...]}.';
comment on column public.directory_founders.linkedin_key is 'Generated: LinkedIn path in lower case without host, query or trailing slash. Makes the same profile unique across in./www. hosts.';

-- Duplicate guards. Names are NOT unique (different people share names); the slug and the
-- LinkedIn profile are.
create unique index if not exists directory_founders_slug_key
  on public.directory_founders (slug);
create unique index if not exists directory_founders_linkedin_key_key
  on public.directory_founders (linkedin_key) where linkedin_key is not null;

create index if not exists directory_founders_search_idx   on public.directory_founders using gin (search_vector);
create index if not exists directory_founders_name_key_idx on public.directory_founders (name_key);
create index if not exists directory_founders_location_idx on public.directory_founders (state, city);
create index if not exists directory_founders_status_idx   on public.directory_founders (verification_status);

drop trigger if exists rf_directory_founders_before_write on public.directory_founders;
create trigger rf_directory_founders_before_write
  before insert or update on public.directory_founders
  for each row execute function public.rf_directory_before_write();


-- ---------------------------------------------------------------------------
-- 4. directory_startup_founders (link; the role belongs to the person AT that startup)
-- ---------------------------------------------------------------------------
create table if not exists public.directory_startup_founders (
  startup_id           uuid not null references public.directory_startups (id) on delete cascade,
  founder_id           uuid not null references public.directory_founders (id) on delete cascade,
  role                 text,
  source_urls          text[] not null default '{}',
  verification_status  text not null default 'unverified',
  last_verified_at     timestamptz,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),

  primary key (startup_id, founder_id),

  constraint directory_startup_founders_role_len     check (role is null or char_length(btrim(role)) between 2 and 120),
  constraint directory_startup_founders_sources      check (public.rf_urls_ok(source_urls, 20)),
  constraint directory_startup_founders_status_list  check (verification_status in ('unverified', 'verified', 'needs_review')),
  constraint directory_startup_founders_verified_has_evidence check (
    verification_status <> 'verified' or (last_verified_at is not null and cardinality(source_urls) >= 1))
);

comment on table public.directory_startup_founders is 'Which founder is associated with which startup, with the role they hold there. A person may appear for several startups and a startup may have several founders.';

-- The primary key already serves "founders of a startup"; this serves "startups of a founder".
create index if not exists directory_startup_founders_founder_idx
  on public.directory_startup_founders (founder_id);

drop trigger if exists rf_directory_startup_founders_before_write on public.directory_startup_founders;
create trigger rf_directory_startup_founders_before_write
  before insert or update on public.directory_startup_founders
  for each row execute function public.rf_directory_before_write();


-- ---------------------------------------------------------------------------
-- 5. Row Level Security: read-only for signed-in users
-- ---------------------------------------------------------------------------
alter table public.directory_startups         enable row level security;
alter table public.directory_founders         enable row level security;
alter table public.directory_startup_founders enable row level security;

drop policy if exists "rf_directory_startups_read" on public.directory_startups;
create policy "rf_directory_startups_read" on public.directory_startups
  for select to authenticated using (true);

drop policy if exists "rf_directory_founders_read" on public.directory_founders;
create policy "rf_directory_founders_read" on public.directory_founders
  for select to authenticated using (true);

drop policy if exists "rf_directory_startup_founders_read" on public.directory_startup_founders;
create policy "rf_directory_startup_founders_read" on public.directory_startup_founders
  for select to authenticated using (true);

-- There is deliberately NO insert/update/delete policy and NO policy for `anon`: signed-out visitors
-- see nothing, and signed-in users can never change the dataset through the API.

-- Privileges on top of RLS. Supabase grants new tables to anon/authenticated by default, so remove that
-- first, then give back read access to signed-in users only. The service role (server-side only)
-- bypasses RLS and is the controlled writer, together with migrations run by the database owner.
revoke all on table public.directory_startups         from anon, authenticated;
revoke all on table public.directory_founders         from anon, authenticated;
revoke all on table public.directory_startup_founders from anon, authenticated;

grant select on table public.directory_startups         to authenticated;
grant select on table public.directory_founders         to authenticated;
grant select on table public.directory_startup_founders to authenticated;

grant all on table public.directory_startups         to service_role;
grant all on table public.directory_founders         to service_role;
grant all on table public.directory_startup_founders to service_role;
