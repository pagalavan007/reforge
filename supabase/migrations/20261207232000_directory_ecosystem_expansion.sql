-- Generated from data/directory/ecosystem-expansion-20261207.json.
-- Additive and idempotent: existing records and founder email-discovery data are preserved.
-- Unknown facts remain NULL; field_sources records the evidence used for populated fields.
-- Rebuild with: node scripts/generate-directory-migration.mjs supabase/migrations/<new-file>.sql data/directory/ecosystem-expansion-20261207.json

begin;
create temporary table rf_seed_startups (
  slug text, name text, description text, website_url text, industry text, sub_industry text,
  city text, state text, founded_year smallint, stage text, source_urls text[], field_sources jsonb,
  verification_status text, reviewed_on date
);
insert into rf_seed_startups values
  ('postman', 'Postman', 'An API platform for building, testing, documenting, and collaborating on APIs.', 'https://www.postman.com', 'Developer Tools', 'API Platform', 'Bengaluru', 'Karnataka', null, 'Series B and later', array['https://www.postman.com/company/about-postman/', 'https://www.postman.com/company/press-media/', 'https://blog.postman.com/postman-announces-series-d/']::text[], '{"name":["https://www.postman.com/company/about-postman/"],"description":["https://www.postman.com/company/about-postman/"],"website_url":["https://www.postman.com/company/about-postman/"],"industry":["https://www.postman.com/company/about-postman/"],"sub_industry":["https://www.postman.com/company/about-postman/"],"city":["https://www.postman.com/company/press-media/"],"state":["https://www.postman.com/company/press-media/"],"stage":["https://blog.postman.com/postman-announces-series-d/"]}'::jsonb, 'verified', '2026-12-07'),
  ('skyroot-aerospace', 'Skyroot Aerospace', 'An aerospace company developing launch vehicles and space transportation systems in Hyderabad.', 'https://www.skyroot.in', 'Aerospace', 'Space Transportation', 'Hyderabad', 'Telangana', '2018', null, array['https://www.skyroot.in/about-skyroot']::text[], '{"name":["https://www.skyroot.in/about-skyroot"],"description":["https://www.skyroot.in/about-skyroot"],"website_url":["https://www.skyroot.in/about-skyroot"],"industry":["https://www.skyroot.in/about-skyroot"],"sub_industry":["https://www.skyroot.in/about-skyroot"],"city":["https://www.skyroot.in/about-skyroot"],"state":["https://www.skyroot.in/about-skyroot"],"founded_year":["https://www.skyroot.in/about-skyroot"]}'::jsonb, 'verified', '2026-12-07'),
  ('fynd', 'Fynd', 'A retail technology company providing AI-enabled unified commerce and omnichannel retail solutions.', 'https://www.fynd.com', 'Retail Technology', 'Unified Commerce', 'Mumbai', 'Maharashtra', '2012', null, array['https://www.fynd.com/about-us', 'https://www.fynd.com/ai-instructions']::text[], '{"name":["https://www.fynd.com/about-us"],"description":["https://www.fynd.com/about-us"],"website_url":["https://www.fynd.com/ai-instructions"],"industry":["https://www.fynd.com/ai-instructions"],"sub_industry":["https://www.fynd.com/ai-instructions"],"city":["https://www.fynd.com/ai-instructions"],"state":["https://www.fynd.com/ai-instructions"],"founded_year":["https://www.fynd.com/ai-instructions"]}'::jsonb, 'verified', '2026-12-07'),
  ('ofbusiness', 'OfBusiness', 'A B2B commerce and financing group focused on procurement and working-capital needs of small and medium-sized businesses.', 'https://www.ofbusiness.com', 'B2B Commerce', 'SME Procurement and Finance', 'Gurugram', 'Haryana', '2015', 'Series B and later', array['https://www.ofbusiness.com/about', 'https://www.ofbusiness.com/about/contact?tab=offices', 'https://www.ofbusiness.com/about/team?tab=team', 'https://www.ofbusiness.com/press-media/ofbusiness-raises-34-mn-series-d-funding-from-norwest-others/6946', 'https://www.ofbusiness.com/press-media/ofbusiness-fy23-operating-revenue-doubles-to-rs-15432-crore-profit-at-rs-463-crore/112090']::text[], '{"name":["https://www.ofbusiness.com/about"],"description":["https://www.ofbusiness.com/about"],"website_url":["https://www.ofbusiness.com/about"],"industry":["https://www.ofbusiness.com/about"],"sub_industry":["https://www.ofbusiness.com/about"],"city":["https://www.ofbusiness.com/about/contact?tab=offices"],"state":["https://www.ofbusiness.com/about/contact?tab=offices"],"founded_year":["https://www.ofbusiness.com/press-media/ofbusiness-fy23-operating-revenue-doubles-to-rs-15432-crore-profit-at-rs-463-crore/112090"],"stage":["https://www.ofbusiness.com/press-media/ofbusiness-raises-34-mn-series-d-funding-from-norwest-others/6946"]}'::jsonb, 'verified', '2026-12-07'),
  ('firstcry', 'FirstCry', 'A multi-channel retail platform for mothers'', babies'', and kids'' products.', 'https://www.firstcry.com', 'E-commerce', 'Parenting and Kids Retail', 'Pune', 'Maharashtra', '2010', 'Public', array['https://www.firstcry.com/investor-relations/', 'https://www.firstcry.com/investor-relations/governance-board-members', 'https://www.linkedin.com/company/firstcry/']::text[], '{"name":["https://www.firstcry.com/investor-relations/"],"description":["https://www.firstcry.com/investor-relations/"],"website_url":["https://www.firstcry.com/investor-relations/"],"industry":["https://www.firstcry.com/investor-relations/"],"sub_industry":["https://www.firstcry.com/investor-relations/"],"city":["https://www.firstcry.com/investor-relations/","https://www.firstcry.com/investor-relations/governance-board-members"],"state":["https://www.firstcry.com/investor-relations/"],"founded_year":["https://www.firstcry.com/investor-relations/"],"stage":["https://www.firstcry.com/investor-relations/"]}'::jsonb, 'verified', '2026-12-07');

create temporary table rf_seed_founders (
  slug text, full_name text, bio text, linkedin_url text, other_profile_urls text[], city text, state text, country text,
  source_urls text[], field_sources jsonb, verification_status text, reviewed_on date
);
insert into rf_seed_founders values
  ('abhinav-asthana', 'Abhinav Asthana', 'Postman''s CEO and co-founder. He began Postman as a project to simplify API testing.', null, array[]::text[], null, null, null, array['https://www.postman.com/company/about-postman/']::text[], '{"full_name":["https://www.postman.com/company/about-postman/"],"bio":["https://www.postman.com/company/about-postman/"]}'::jsonb, 'verified', '2026-12-07'),
  ('ankit-sobti', 'Ankit Sobti', 'Postman co-founder and CTO. The company biography notes prior engineering roles at Adobe and Yahoo.', null, array[]::text[], null, null, null, array['https://www.postman.com/company/about-postman/', 'https://www.postman.com/company/press-media/']::text[], '{"full_name":["https://www.postman.com/company/about-postman/"],"bio":["https://www.postman.com/company/press-media/"]}'::jsonb, 'verified', '2026-12-07'),
  ('abhijit-kane', 'Abhijit Kane', 'Postman co-founder and product architect. The company biography notes prior software engineering roles at Adobe, Walmart, and TeliportMe.', null, array[]::text[], null, null, null, array['https://www.postman.com/company/about-postman/', 'https://www.postman.com/company/press-media/']::text[], '{"full_name":["https://www.postman.com/company/about-postman/"],"bio":["https://www.postman.com/company/press-media/"]}'::jsonb, 'verified', '2026-12-07'),
  ('pawan-kumar-chandana', 'Pawan Kumar Chandana', 'Skyroot co-founder and CEO; the company describes him as a space scientist turned entrepreneur.', null, array[]::text[], null, null, null, array['https://www.skyroot.in/about-skyroot']::text[], '{"full_name":["https://www.skyroot.in/about-skyroot"],"bio":["https://www.skyroot.in/about-skyroot"]}'::jsonb, 'verified', '2026-12-07'),
  ('naga-bharath-daka', 'Naga Bharath Daka', 'Skyroot co-founder; the company describes him as a space scientist turned entrepreneur.', null, array[]::text[], null, null, null, array['https://www.skyroot.in/about-skyroot']::text[], '{"full_name":["https://www.skyroot.in/about-skyroot"],"bio":["https://www.skyroot.in/about-skyroot"]}'::jsonb, 'verified', '2026-12-07'),
  ('farooq-adam', 'Farooq Adam', 'Fynd founder who leads the company''s commerce ecosystem and partnerships.', null, array[]::text[], null, null, null, array['https://www.fynd.com/about-us', 'https://www.fynd.com/ai-instructions']::text[], '{"full_name":["https://www.fynd.com/ai-instructions"],"bio":["https://www.fynd.com/about-us"]}'::jsonb, 'verified', '2026-12-07'),
  ('sreeraman-mohan-girija', 'Sreeraman Mohan Girija', 'Fynd founder who leads the company''s AI initiatives.', null, array[]::text[], null, null, null, array['https://www.fynd.com/about-us', 'https://www.fynd.com/ai-instructions']::text[], '{"full_name":["https://www.fynd.com/ai-instructions"],"bio":["https://www.fynd.com/about-us"]}'::jsonb, 'verified', '2026-12-07'),
  ('asish-mohapatra', 'Asish Mohapatra', 'OfBusiness co-founder and CEO with previous work in investing, management consulting, and supply-chain operations; the company lists B.Tech and MBA qualifications.', null, array[]::text[], null, null, null, array['https://www.ofbusiness.com/about/team?tab=team']::text[], '{"full_name":["https://www.ofbusiness.com/about/team?tab=team"],"bio":["https://www.ofbusiness.com/about/team?tab=team"]}'::jsonb, 'verified', '2026-12-07'),
  ('bhuvan-gupta', 'Bhuvan Gupta', 'OfBusiness co-founder and CTO; the company lists prior engineering work at Snapdeal and B.E. and MBA qualifications.', null, array[]::text[], null, null, null, array['https://www.ofbusiness.com/about/team?tab=team']::text[], '{"full_name":["https://www.ofbusiness.com/about/team?tab=team"],"bio":["https://www.ofbusiness.com/about/team?tab=team"]}'::jsonb, 'verified', '2026-12-07'),
  ('ruchi-kalra', 'Ruchi Kalra', 'OfBusiness co-founder and CEO of Financial Services; the company lists prior work at McKinsey and Evalueserve.', null, array[]::text[], null, null, null, array['https://www.ofbusiness.com/about/team?tab=team']::text[], '{"full_name":["https://www.ofbusiness.com/about/team?tab=team"],"bio":["https://www.ofbusiness.com/about/team?tab=team"]}'::jsonb, 'verified', '2026-12-07'),
  ('vasant-sridhar', 'Vasant Sridhar', 'OfBusiness co-founder and Chief Strategy Officer; the company lists a B.Tech from IIT Madras and prior work at ITC.', null, array[]::text[], null, null, null, array['https://www.ofbusiness.com/about/team?tab=team']::text[], '{"full_name":["https://www.ofbusiness.com/about/team?tab=team"],"bio":["https://www.ofbusiness.com/about/team?tab=team"]}'::jsonb, 'verified', '2026-12-07'),
  ('supam-maheshwari', 'Supam Maheshwari', null, null, array[]::text[], null, null, null, array['https://www.linkedin.com/company/firstcry/', 'https://www.firstcry.com/investor-relations/governance-board-members']::text[], '{"full_name":["https://www.linkedin.com/company/firstcry/"]}'::jsonb, 'verified', '2026-12-07'),
  ('amitava-saha', 'Amitava Saha', null, null, array[]::text[], null, null, null, array['https://www.linkedin.com/company/firstcry/']::text[], '{"full_name":["https://www.linkedin.com/company/firstcry/"]}'::jsonb, 'verified', '2026-12-07');

create temporary table rf_seed_links (
  startup_slug text, founder_slug text, role text, source_urls text[]
);
insert into rf_seed_links values
  ('postman', 'abhinav-asthana', 'Co-founder', array['https://www.postman.com/company/about-postman/']::text[]),
  ('postman', 'ankit-sobti', 'Co-founder', array['https://www.postman.com/company/about-postman/', 'https://www.postman.com/company/press-media/']::text[]),
  ('postman', 'abhijit-kane', 'Co-founder', array['https://www.postman.com/company/about-postman/', 'https://www.postman.com/company/press-media/']::text[]),
  ('skyroot-aerospace', 'pawan-kumar-chandana', 'Co-founder and CEO', array['https://www.skyroot.in/about-skyroot']::text[]),
  ('skyroot-aerospace', 'naga-bharath-daka', 'Co-founder', array['https://www.skyroot.in/about-skyroot']::text[]),
  ('fynd', 'farooq-adam', 'Founder', array['https://www.fynd.com/about-us', 'https://www.fynd.com/ai-instructions']::text[]),
  ('fynd', 'sreeraman-mohan-girija', 'Founder', array['https://www.fynd.com/about-us', 'https://www.fynd.com/ai-instructions']::text[]),
  ('ofbusiness', 'asish-mohapatra', 'Co-founder and CEO', array['https://www.ofbusiness.com/about/team?tab=team']::text[]),
  ('ofbusiness', 'bhuvan-gupta', 'Co-founder and CTO', array['https://www.ofbusiness.com/about/team?tab=team']::text[]),
  ('ofbusiness', 'ruchi-kalra', 'Co-founder', array['https://www.ofbusiness.com/about/team?tab=team']::text[]),
  ('ofbusiness', 'vasant-sridhar', 'Co-founder', array['https://www.ofbusiness.com/about/team?tab=team']::text[]),
  ('firstcry', 'supam-maheshwari', 'Co-founder and CEO', array['https://www.linkedin.com/company/firstcry/', 'https://www.firstcry.com/investor-relations/governance-board-members']::text[]),
  ('firstcry', 'amitava-saha', 'Co-founder', array['https://www.linkedin.com/company/firstcry/']::text[]);

do $$
begin
  if exists (
    select 1 from rf_seed_startups seed join public.directory_startups current
      on seed.slug <> current.slug and (
        (seed.website_url is not null and current.website_domain = regexp_replace(lower(substring(seed.website_url from '^https?://([^/?#:]+)')), '^www[.]', ''))
        or (current.name_key = lower(regexp_replace(seed.name, '[^[:alnum:]]+', '', 'g')) and coalesce(lower(current.city), '') = coalesce(lower(seed.city), ''))
      )
  ) then raise exception 'Directory import stopped: startup slug, website domain, or normalized name/location may already identify another startup.'; end if;
  if exists (
    select 1 from rf_seed_founders seed join public.directory_founders current
      on seed.slug <> current.slug and (
        (seed.linkedin_url is not null and current.linkedin_key = lower(rtrim(regexp_replace(regexp_replace(seed.linkedin_url, '^https?://([a-z0-9-]+[.])*linkedin[.]com/', '', 'i'), '[?#].*$', ''), '/')))
        or current.name_key = lower(regexp_replace(seed.full_name, '[^[:alnum:]]+', '', 'g'))
      )
  ) then raise exception 'Directory import stopped: a founder name or LinkedIn profile may already identify another founder; resolve the duplicate before importing.'; end if;
  if exists (select 1 from rf_seed_links link left join rf_seed_startups startup on startup.slug = link.startup_slug left join rf_seed_founders founder on founder.slug = link.founder_slug where startup.slug is null or founder.slug is null) then
    raise exception 'Directory import stopped: founder-startup link has no matching imported record.';
  end if;
end
$$;

insert into public.directory_startups
  (slug, name, description, website_url, industry, sub_industry, city, state, country, founded_year, stage,
   source_urls, field_sources, verification_status, last_verified_at)
select slug, name, description, website_url, industry, sub_industry, city, state, 'India', founded_year, stage,
       source_urls, field_sources, verification_status, (reviewed_on::text || ' 00:00:00+00')::timestamptz
from rf_seed_startups
on conflict (slug) do update set
  description = coalesce(directory_startups.description, excluded.description),
  website_url = coalesce(directory_startups.website_url, excluded.website_url),
  industry = coalesce(directory_startups.industry, excluded.industry),
  sub_industry = coalesce(directory_startups.sub_industry, excluded.sub_industry),
  city = coalesce(directory_startups.city, excluded.city), state = coalesce(directory_startups.state, excluded.state),
  founded_year = coalesce(directory_startups.founded_year, excluded.founded_year), stage = coalesce(directory_startups.stage, excluded.stage),
  source_urls = (select coalesce(array_agg(distinct source), '{}'::text[]) from unnest(directory_startups.source_urls || excluded.source_urls) source),
  field_sources = directory_startups.field_sources || excluded.field_sources,
  verification_status = case when directory_startups.verification_status = 'verified' or excluded.verification_status = 'verified' then 'verified' else excluded.verification_status end,
  last_verified_at = greatest(directory_startups.last_verified_at, excluded.last_verified_at);

insert into public.directory_founders
  (slug, full_name, bio, linkedin_url, other_profile_urls, city, state, country, source_urls, field_sources, verification_status, last_verified_at)
select slug, full_name, bio, linkedin_url, other_profile_urls, city, state, country, source_urls, field_sources, verification_status,
       (reviewed_on::text || ' 00:00:00+00')::timestamptz
from rf_seed_founders
on conflict (slug) do update set
  bio = coalesce(directory_founders.bio, excluded.bio), linkedin_url = coalesce(directory_founders.linkedin_url, excluded.linkedin_url),
  other_profile_urls = (select coalesce(array_agg(distinct profile), '{}'::text[]) from unnest(directory_founders.other_profile_urls || excluded.other_profile_urls) profile),
  city = coalesce(excluded.city, directory_founders.city), state = coalesce(excluded.state, directory_founders.state), country = coalesce(excluded.country, directory_founders.country),
  source_urls = (select coalesce(array_agg(distinct source), '{}'::text[]) from unnest(directory_founders.source_urls || excluded.source_urls) source),
  field_sources = directory_founders.field_sources || excluded.field_sources,
  verification_status = case when directory_founders.verification_status = 'verified' or excluded.verification_status = 'verified' then 'verified' else excluded.verification_status end,
  last_verified_at = greatest(directory_founders.last_verified_at, excluded.last_verified_at);

insert into public.directory_startup_founders (startup_id, founder_id, role, source_urls, verification_status, last_verified_at)
select s.id, f.id, seed.role, seed.source_urls, 'verified', timestamptz '2026-12-07 00:00:00+00'
from rf_seed_links seed join public.directory_startups s on s.slug = seed.startup_slug join public.directory_founders f on f.slug = seed.founder_slug
on conflict (startup_id, founder_id) do update set
  role = coalesce(excluded.role, directory_startup_founders.role),
  source_urls = (select coalesce(array_agg(distinct source), '{}'::text[]) from unnest(directory_startup_founders.source_urls || excluded.source_urls) source),
  verification_status = case when directory_startup_founders.verification_status = 'verified' or excluded.verification_status = 'verified' then 'verified' else excluded.verification_status end,
  last_verified_at = greatest(directory_startup_founders.last_verified_at, excluded.last_verified_at);

notify pgrst, 'reload schema';
drop table rf_seed_links; drop table rf_seed_founders; drop table rf_seed_startups;
commit;
