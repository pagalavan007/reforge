-- ============================================================================
-- ReachForge Set 7B: founder discovery read model.
--
-- Apply after 20261207160000_correct_meesho_website_source.sql. Safe to run more than once (create or
-- replace). It contains no secrets and creates NO new table and NO new data: it only reshapes the
-- existing directory_startups / directory_founders / directory_startup_founders tables for reading.
--
-- Why a view. The discovery page needs one row per founder-at-a-startup, searched across founder AND
-- startup text together, filtered on startup columns (industry, state, city, stage) and paginated with an
-- exact count. PostgREST cannot express "founder name OR startup name OR industry" across joined tables in
-- one request, so the join lives here, once, and the app queries it like a table.
--
-- 1. public.directory_founder_cards
--      One row per directory_startup_founders link, joined to its founder and startup.
--      * security_invoker = true: the view runs with the CALLER'S privileges, so the existing Row Level Security
--        and grants on the three base tables decide what is visible. The view adds no access of its own.
--      * SELECT is granted to `authenticated` only (and service_role). `anon` gets nothing.
--      * founders with no link and startups with no founder do not appear: there is no card to show.
--      * No email, phone or contact column exists in the base tables, so none can appear here.
--      * Founder `bio` is searchable (it is part of search_vector) but is not returned: the cards do not show it
--        and the profile page reads it through the existing getDirectoryFounder helper.
--      * search_vector concatenates the stored founder and startup vectors plus the role. It is computed per
--        query (it cannot use the GIN indexes of the base tables), which is fine for a curated directory of
--        thousands of rows; revisit with a materialised column if the directory grows by orders of magnitude.
--
-- 2. public.directory_discovery_filter_options()
--      Distinct industry / state / city / stage values among startups that have at least one founder link,
--      so the filter dropdowns only offer values that can return results. security invoker, same grants.
-- ============================================================================

create or replace view public.directory_founder_cards
with (security_invoker = true) as
select
  l.startup_id,
  l.founder_id,

  -- the link: the person's role AT this startup, and the evidence for it
  l.role,
  l.source_urls         as link_source_urls,
  l.verification_status as link_verification_status,
  l.last_verified_at    as link_last_verified_at,

  -- the founder
  f.slug                as founder_slug,
  f.full_name,
  f.linkedin_url        as founder_linkedin_url,
  f.other_profile_urls  as founder_other_profile_urls,
  f.city                as founder_city,
  f.state               as founder_state,
  f.country             as founder_country,
  f.source_urls         as founder_source_urls,
  f.verification_status as founder_verification_status,
  f.last_verified_at    as founder_last_verified_at,

  -- the startup
  s.slug                as startup_slug,
  s.name                as startup_name,
  s.description         as startup_description,
  s.website_url         as startup_website_url,
  s.linkedin_url        as startup_linkedin_url,
  s.industry,
  s.sub_industry,
  s.city                as startup_city,
  s.state               as startup_state,
  s.founded_year,
  s.stage,
  s.source_urls         as startup_source_urls,
  s.verification_status as startup_verification_status,
  s.last_verified_at    as startup_last_verified_at,

  -- free-text search over founder name/bio/location, startup name/industry/location/description and the role
  (
    f.search_vector
    || s.search_vector
    || setweight(to_tsvector('simple'::regconfig, coalesce(l.role, '')), 'B')
  ) as search_vector
from public.directory_startup_founders l
join public.directory_founders f on f.id = l.founder_id
join public.directory_startups s on s.id = l.startup_id;

comment on view public.directory_founder_cards is
  'Read model for founder discovery: one row per founder-at-a-startup. security_invoker, so base-table RLS applies. Read-only; no contact columns exist.';

-- Supabase grants new relations to anon/authenticated by default: remove that, then allow signed-in reads only.
revoke all on table public.directory_founder_cards from public, anon, authenticated;
grant select on table public.directory_founder_cards to authenticated;
grant select on table public.directory_founder_cards to service_role;


create or replace function public.directory_discovery_filter_options()
returns table (kind text, value text)
language sql
stable
security invoker
set search_path = ''
as $$
  with linked as (
    select s.industry, s.state, s.city, s.stage
    from public.directory_startups s
    where exists (select 1 from public.directory_startup_founders l where l.startup_id = s.id)
  )
  select 'industry'::text, min(industry) from linked where industry is not null group by lower(industry)
  union all
  select 'state'::text, min(state) from linked where state is not null group by lower(state)
  union all
  select 'city'::text, min(city) from linked where city is not null group by lower(city)
  union all
  select 'stage'::text, stage from linked where stage is not null group by stage
  order by 1, 2
$$;

comment on function public.directory_discovery_filter_options() is
  'Distinct industry/state/city/stage values among startups that have at least one linked founder. security invoker.';

revoke all on function public.directory_discovery_filter_options() from public, anon, authenticated;
grant execute on function public.directory_discovery_filter_options() to authenticated, service_role;

-- Make the new view and function visible to the API without waiting for the schema cache to refresh.
notify pgrst, 'reload schema';
