-- ============================================================================
-- ReachForge Set 7A: initial verified seed for the startup/founder directory.
--
-- Apply after 20261207140000_directory_startups_and_founders.sql. Safe to run more than once:
-- every insert is an upsert keyed on the slug (or on the startup/founder pair), and an update never
-- replaces an existing value with an empty one.
--
-- Provenance. Each fact below was read on 2026-12-07 on the official company page named in its
-- source_urls / field_sources. Where official pages did not state a fact, or public sources disagreed,
-- the column is left NULL and `notes` says why. Nothing was crawled or collected in bulk: each page was
-- opened individually. No email addresses, phone numbers or guessed profile links are included.
--
-- Official pages used
--   Razorpay  https://razorpay.com/about/  and  https://razorpay.com/newsroom/leadership-team/
--   Zerodha   https://zerodha.com/about
--   Meesho    https://www.meesho.io/life  (leadership section)  and the YC company profile for location
-- Secondary page used only for founder background of the Razorpay founders:
--   https://yourstory.com/2017/08/razorpay-digital-payments-platform
-- ============================================================================


-- ---------------------------------------------------------------------------
-- Startups
-- ---------------------------------------------------------------------------
insert into public.directory_startups
  (slug, name, description, website_url, linkedin_url, other_profile_urls, industry, sub_industry,
   city, state, founded_year, stage, source_urls, field_sources, verification_status, last_verified_at, notes)
values
  (
    'razorpay', 'Razorpay',
    'Payments and business-banking company in India. Provides payment acceptance and disbursement for businesses, current accounts and working capital loans.',
    'https://razorpay.com', 'https://linkedin.com/company/razorpay', '{}',
    'Fintech', 'Payments',
    'Bengaluru', 'Karnataka', null, null,
    array['https://razorpay.com/about/', 'https://razorpay.com/newsroom/leadership-team/'],
    '{
      "name": ["https://razorpay.com/about/"],
      "description": ["https://razorpay.com/about/"],
      "website_url": ["https://razorpay.com/about/"],
      "linkedin_url": ["https://razorpay.com/about/"],
      "industry": ["https://razorpay.com/about/"],
      "sub_industry": ["https://razorpay.com/about/"],
      "city": ["https://razorpay.com/about/"],
      "state": ["https://razorpay.com/about/"]
    }'::jsonb,
    'verified', timestamptz '2026-12-07 00:00:00+00',
    'founded_year left empty: public sources disagree (2013, 2014 and 2015 all appear) and the official pages checked give no year. Stage left empty: not stated on the official pages checked. City and state are from the Bangalore Headquarters entry on the official About page.'
  ),
  (
    'zerodha', 'Zerodha',
    'Stockbroker in India that pioneered the discount broking model there. Also runs investor-education initiatives and Rainmatter, a fintech fund and incubator.',
    'https://zerodha.com', 'https://linkedin.com/company/zerodha', '{}',
    'Fintech', 'Stockbroking',
    'Bengaluru', 'Karnataka', 2010, 'Bootstrapped',
    array['https://zerodha.com/about'],
    '{
      "name": ["https://zerodha.com/about"],
      "description": ["https://zerodha.com/about"],
      "website_url": ["https://zerodha.com/about"],
      "linkedin_url": ["https://zerodha.com/about"],
      "industry": ["https://zerodha.com/about"],
      "sub_industry": ["https://zerodha.com/about"],
      "city": ["https://zerodha.com/about"],
      "state": ["https://zerodha.com/about"],
      "founded_year": ["https://zerodha.com/about"],
      "stage": ["https://zerodha.com/about"]
    }'::jsonb,
    'verified', timestamptz '2026-12-07 00:00:00+00',
    'Operations began on 15 August 2010 per the official About page. Stage Bootstrapped reflects the About page statement that the founder bootstrapped the company when starting it; it is not a current funding-round claim. City and state come from the registered address on that page.'
  ),
  (
    'meesho', 'Meesho',
    'Indian e-commerce marketplace that aims to let anyone start an online business without upfront investment.',
    'https://www.meesho.com', 'https://www.linkedin.com/company/meesho', '{}',
    'E-commerce', 'Marketplace',
    'Bengaluru', 'Karnataka', 2015, null,
    array['https://www.meesho.io/life', 'https://www.ycombinator.com/companies/meesho/jobs'],
    '{
      "name": ["https://www.meesho.io/life"],
      "description": ["https://www.meesho.io/life"],
      "website_url": ["https://www.ycombinator.com/companies/meesho/jobs"],
      "linkedin_url": ["https://www.meesho.io/life"],
      "industry": ["https://www.meesho.io/life"],
      "sub_industry": ["https://www.meesho.io/life"],
      "city": ["https://www.ycombinator.com/companies/meesho/jobs"],
      "founded_year": ["https://www.meesho.io/life", "https://www.ycombinator.com/companies/meesho/jobs"]
    }'::jsonb,
    'verified', timestamptz '2026-12-07 00:00:00+00',
    'Official page says the company was founded in late 2015. City is from the YC company profile; state is inferred from the city. Stage left empty: not stated on the official page checked.'
  )
on conflict (slug) do update set
  name               = excluded.name,
  description        = coalesce(excluded.description, public.directory_startups.description),
  website_url        = coalesce(excluded.website_url, public.directory_startups.website_url),
  linkedin_url       = coalesce(excluded.linkedin_url, public.directory_startups.linkedin_url),
  other_profile_urls = case when cardinality(excluded.other_profile_urls) > 0
                            then excluded.other_profile_urls else public.directory_startups.other_profile_urls end,
  industry           = coalesce(excluded.industry, public.directory_startups.industry),
  sub_industry       = coalesce(excluded.sub_industry, public.directory_startups.sub_industry),
  city               = coalesce(excluded.city, public.directory_startups.city),
  state              = coalesce(excluded.state, public.directory_startups.state),
  founded_year       = coalesce(excluded.founded_year, public.directory_startups.founded_year),
  stage              = coalesce(excluded.stage, public.directory_startups.stage),
  source_urls        = excluded.source_urls,
  field_sources      = public.directory_startups.field_sources || excluded.field_sources,
  verification_status = excluded.verification_status,
  last_verified_at   = greatest(excluded.last_verified_at, public.directory_startups.last_verified_at),
  notes              = coalesce(excluded.notes, public.directory_startups.notes);


-- ---------------------------------------------------------------------------
-- Founders
-- ---------------------------------------------------------------------------
insert into public.directory_founders
  (slug, full_name, bio, linkedin_url, other_profile_urls, city, state, country,
   source_urls, field_sources, verification_status, last_verified_at)
values
  (
    'harshil-mathur', 'Harshil Mathur',
    'IIT Roorkee alumnus who co-founded Razorpay with Shashank Kumar. Before starting Razorpay he worked at the oilfield services company Schlumberger.',
    null, '{}', null, null, null,
    array['https://razorpay.com/newsroom/leadership-team/', 'https://razorpay.com/about/', 'https://yourstory.com/2017/08/razorpay-digital-payments-platform'],
    '{
      "full_name": ["https://razorpay.com/newsroom/leadership-team/"],
      "bio": ["https://razorpay.com/about/", "https://yourstory.com/2017/08/razorpay-digital-payments-platform"]
    }'::jsonb,
    'verified', timestamptz '2026-12-07 00:00:00+00'
  ),
  (
    'shashank-kumar', 'Shashank Kumar',
    'IIT Roorkee alumnus who co-founded Razorpay with Harshil Mathur. Before starting Razorpay he worked at Microsoft in the US.',
    null, '{}', null, null, null,
    array['https://razorpay.com/newsroom/leadership-team/', 'https://razorpay.com/about/', 'https://yourstory.com/2017/08/razorpay-digital-payments-platform'],
    '{
      "full_name": ["https://razorpay.com/newsroom/leadership-team/"],
      "bio": ["https://razorpay.com/about/", "https://yourstory.com/2017/08/razorpay-digital-payments-platform"]
    }'::jsonb,
    'verified', timestamptz '2026-12-07 00:00:00+00'
  ),
  (
    'nithin-kamath', 'Nithin Kamath',
    'Founded Zerodha in 2010 after about a decade as a trader. Serves on the SEBI Secondary Market Advisory Committee and the Market Data Advisory Committee.',
    null, array['https://nithinkamath.me/', 'https://twitter.com/Nithin0dha'], null, null, null,
    array['https://zerodha.com/about'],
    '{
      "full_name": ["https://zerodha.com/about"],
      "bio": ["https://zerodha.com/about"],
      "other_profile_urls": ["https://zerodha.com/about"]
    }'::jsonb,
    'verified', timestamptz '2026-12-07 00:00:00+00'
  ),
  (
    'nikhil-kamath', 'Nikhil Kamath',
    'Investor and Zerodha co-founder who heads financial planning at the company.',
    null, '{}', null, null, null,
    array['https://zerodha.com/about'],
    '{
      "full_name": ["https://zerodha.com/about"],
      "bio": ["https://zerodha.com/about"]
    }'::jsonb,
    'verified', timestamptz '2026-12-07 00:00:00+00'
  ),
  (
    'vidit-aatrey', 'Vidit Aatrey',
    'IIT Delhi alumnus who worked at ITC and InMobi before co-founding Meesho in late 2015 with Sanjeev Barnwal.',
    'https://in.linkedin.com/in/vidit-aatrey-a3639120', array['https://twitter.com/viditaatrey'], null, null, null,
    array['https://www.meesho.io/life'],
    '{
      "full_name": ["https://www.meesho.io/life"],
      "bio": ["https://www.meesho.io/life"],
      "linkedin_url": ["https://www.meesho.io/life"],
      "other_profile_urls": ["https://www.meesho.io/life"]
    }'::jsonb,
    'verified', timestamptz '2026-12-07 00:00:00+00'
  ),
  (
    'sanjeev-barnwal', 'Sanjeev Barnwal',
    'IIT Delhi (2012) alumnus who worked on the DSLR development team at Sony in Japan before co-founding Meesho in 2015 and building its engineering team.',
    'https://in.linkedin.com/in/sanjeev-barnwal-4099341b', array['https://twitter.com/barnwalsanjeev'], null, null, null,
    array['https://www.meesho.io/life'],
    '{
      "full_name": ["https://www.meesho.io/life"],
      "bio": ["https://www.meesho.io/life"],
      "linkedin_url": ["https://www.meesho.io/life"],
      "other_profile_urls": ["https://www.meesho.io/life"]
    }'::jsonb,
    'verified', timestamptz '2026-12-07 00:00:00+00'
  )
on conflict (slug) do update set
  full_name          = excluded.full_name,
  bio                = coalesce(excluded.bio, public.directory_founders.bio),
  linkedin_url       = coalesce(excluded.linkedin_url, public.directory_founders.linkedin_url),
  other_profile_urls = case when cardinality(excluded.other_profile_urls) > 0
                            then excluded.other_profile_urls else public.directory_founders.other_profile_urls end,
  city               = coalesce(excluded.city, public.directory_founders.city),
  state              = coalesce(excluded.state, public.directory_founders.state),
  country            = coalesce(excluded.country, public.directory_founders.country),
  source_urls        = excluded.source_urls,
  field_sources      = public.directory_founders.field_sources || excluded.field_sources,
  verification_status = excluded.verification_status,
  last_verified_at   = greatest(excluded.last_verified_at, public.directory_founders.last_verified_at);


-- ---------------------------------------------------------------------------
-- Startup <-> founder links (role exactly as the official page words it)
-- ---------------------------------------------------------------------------
insert into public.directory_startup_founders
  (startup_id, founder_id, role, source_urls, verification_status, last_verified_at)
select s.id, f.id, v.role, v.source_urls, 'verified', timestamptz '2026-12-07 00:00:00+00'
from (values
  ('razorpay', 'harshil-mathur',  'CEO and Co-founder',                 array['https://razorpay.com/newsroom/leadership-team/']),
  ('razorpay', 'shashank-kumar',  'MD and Co-founder',                  array['https://razorpay.com/newsroom/leadership-team/']),
  ('zerodha',  'nithin-kamath',   'Founder, CEO',                       array['https://zerodha.com/about']),
  ('zerodha',  'nikhil-kamath',   'Co-founder & CFO',                   array['https://zerodha.com/about']),
  ('meesho',   'vidit-aatrey',    'Co-Founder and Chief Executive Officer', array['https://www.meesho.io/life']),
  ('meesho',   'sanjeev-barnwal', 'Co-Founder and Chief Technology Officer', array['https://www.meesho.io/life'])
) as v(startup_slug, founder_slug, role, source_urls)
join public.directory_startups s on s.slug = v.startup_slug
join public.directory_founders f on f.slug = v.founder_slug
on conflict (startup_id, founder_id) do update set
  role               = coalesce(excluded.role, public.directory_startup_founders.role),
  source_urls        = excluded.source_urls,
  verification_status = excluded.verification_status,
  last_verified_at   = greatest(excluded.last_verified_at, public.directory_startup_founders.last_verified_at);
