-- Expand the curated directory with additional founders documented on official company sources.
-- This is additive and idempotent; the original seed migration and existing rows remain untouched.
-- Sources were checked on 2026-12-07. No email addresses or private contact details are included.
--
-- Official sources:
--   PhonePe founders/business: https://www.phonepe.com/about-us/
--   PhonePe founder roles: https://ir.phonepe.com/governance/
--   PhonePe founding year: https://www.phonepe.com/press/phonepe-raises-growth-funds-at-a-12-billion-valuation-led-by-general-atlantic/
--   Groww origin and four founders: https://groww.in/investor-relations/our-story
--   Groww current leadership roles: https://groww.in/investor-relations/governance/board-of-directors
--   Groww founders/operations: https://groww.in/blog/about-groww-founders-journey-investors-and-more
--   Swiggy business/head office: https://www.swiggy.com/corporate/profile-detail-page/

insert into public.directory_startups
  (slug, name, description, website_url, industry, sub_industry, city, state, founded_year,
   source_urls, field_sources, verification_status, last_verified_at, notes)
values
  (
    'phonepe', 'PhonePe',
    'India-headquartered technology company whose businesses include a digital payments platform and financial services.',
    'https://www.phonepe.com', 'Fintech', 'Digital Payments', null, null, 2015,
    array['https://www.phonepe.com/about-us/', 'https://ir.phonepe.com/governance/', 'https://www.phonepe.com/press/phonepe-raises-growth-funds-at-a-12-billion-valuation-led-by-general-atlantic/'],
    '{
      "name": ["https://www.phonepe.com/about-us/"],
      "description": ["https://www.phonepe.com/about-us/"],
      "website_url": ["https://www.phonepe.com/about-us/"],
      "industry": ["https://www.phonepe.com/about-us/"],
      "sub_industry": ["https://www.phonepe.com/about-us/"],
      "founded_year": ["https://www.phonepe.com/press/phonepe-raises-growth-funds-at-a-12-billion-valuation-led-by-general-atlantic/"]
    }'::jsonb,
    'verified', timestamptz '2026-12-07 00:00:00+00',
    'City and state left empty because the official pages cited here do not establish a current office location.'
  ),
  (
    'groww', 'Groww',
    'Indian investing platform that began with a mutual-fund investment product and has expanded its investment offerings.',
    'https://groww.in', 'Fintech', 'Investing', 'Bengaluru', null, null,
    array['https://groww.in/investor-relations/our-story', 'https://groww.in/investor-relations/governance/board-of-directors', 'https://groww.in/blog/about-groww-founders-journey-investors-and-more'],
    '{
      "name": ["https://groww.in/investor-relations/our-story"],
      "description": ["https://groww.in/investor-relations/our-story"],
      "website_url": ["https://groww.in/investor-relations/our-story"],
      "industry": ["https://groww.in/investor-relations/our-story"],
      "sub_industry": ["https://groww.in/investor-relations/our-story"],
      "city": ["https://groww.in/investor-relations/our-story"]
    }'::jsonb,
    'verified', timestamptz '2026-12-07 00:00:00+00',
    'The official story dates the founding team meeting to 2016, while Groww pages give differing start/launch dates; founded_year is left empty. City follows the source wording Bangalore, normalized as Bengaluru.'
  ),
  (
    'swiggy', 'Swiggy',
    'On-demand convenience platform operating food delivery and other consumer services in India.',
    'https://www.swiggy.com/corporate/', 'Consumer Internet', 'Food Delivery', 'Bengaluru', null, 2014,
    array['https://www.swiggy.com/corporate/', 'https://www.swiggy.com/corporate/profile-detail-page/'],
    '{
      "name": ["https://www.swiggy.com/corporate/"],
      "description": ["https://www.swiggy.com/corporate/"],
      "website_url": ["https://www.swiggy.com/corporate/"],
      "industry": ["https://www.swiggy.com/corporate/"],
      "sub_industry": ["https://www.swiggy.com/corporate/"],
      "city": ["https://www.swiggy.com/corporate/profile-detail-page/"],
      "founded_year": ["https://www.swiggy.com/corporate/"]
    }'::jsonb,
    'verified', timestamptz '2026-12-07 00:00:00+00',
    'Founding year and business description are from Swiggy corporate pages; Bengaluru comes from the official head-office address. State and current stage are left empty.'
  )
on conflict (slug) do update set
  name = excluded.name,
  description = coalesce(excluded.description, public.directory_startups.description),
  website_url = coalesce(excluded.website_url, public.directory_startups.website_url),
  industry = coalesce(excluded.industry, public.directory_startups.industry),
  sub_industry = coalesce(excluded.sub_industry, public.directory_startups.sub_industry),
  city = coalesce(excluded.city, public.directory_startups.city),
  state = coalesce(excluded.state, public.directory_startups.state),
  founded_year = coalesce(excluded.founded_year, public.directory_startups.founded_year),
  source_urls = excluded.source_urls,
  field_sources = public.directory_startups.field_sources || excluded.field_sources,
  verification_status = excluded.verification_status,
  last_verified_at = greatest(excluded.last_verified_at, public.directory_startups.last_verified_at),
  notes = coalesce(excluded.notes, public.directory_startups.notes);

insert into public.directory_founders
  (slug, full_name, source_urls, field_sources, verification_status, last_verified_at)
values
  ('sameer-nigam', 'Sameer Nigam', array['https://www.phonepe.com/about-us/', 'https://ir.phonepe.com/governance/'], '{"full_name": ["https://www.phonepe.com/about-us/"]}'::jsonb, 'verified', timestamptz '2026-12-07 00:00:00+00'),
  ('rahul-chari', 'Rahul Chari', array['https://www.phonepe.com/about-us/', 'https://ir.phonepe.com/governance/'], '{"full_name": ["https://www.phonepe.com/about-us/"]}'::jsonb, 'verified', timestamptz '2026-12-07 00:00:00+00'),
  ('burzin-engineer', 'Burzin Engineer', array['https://www.phonepe.com/about-us/', 'https://ir.phonepe.com/governance/'], '{"full_name": ["https://www.phonepe.com/about-us/"]}'::jsonb, 'verified', timestamptz '2026-12-07 00:00:00+00'),
  ('lalit-keshre', 'Lalit Keshre', array['https://groww.in/investor-relations/our-story', 'https://groww.in/investor-relations/governance/board-of-directors'], '{"full_name": ["https://groww.in/investor-relations/our-story"]}'::jsonb, 'verified', timestamptz '2026-12-07 00:00:00+00'),
  ('harsh-jain', 'Harsh Jain', array['https://groww.in/investor-relations/our-story', 'https://groww.in/investor-relations/governance/board-of-directors'], '{"full_name": ["https://groww.in/investor-relations/our-story"]}'::jsonb, 'verified', timestamptz '2026-12-07 00:00:00+00'),
  ('neeraj-singh', 'Neeraj Singh', array['https://groww.in/investor-relations/our-story', 'https://groww.in/investor-relations/governance/board-of-directors'], '{"full_name": ["https://groww.in/investor-relations/our-story"]}'::jsonb, 'verified', timestamptz '2026-12-07 00:00:00+00'),
  ('ishan-bansal', 'Ishan Bansal', array['https://groww.in/investor-relations/our-story', 'https://groww.in/investor-relations/governance/board-of-directors'], '{"full_name": ["https://groww.in/investor-relations/our-story"]}'::jsonb, 'verified', timestamptz '2026-12-07 00:00:00+00'),
  ('sriharsha-majety', 'Sriharsha Majety', array['https://www.swiggy.com/corporate/profile-detail-page/'], '{"full_name": ["https://www.swiggy.com/corporate/profile-detail-page/"]}'::jsonb, 'verified', timestamptz '2026-12-07 00:00:00+00')
on conflict (slug) do update set
  full_name = excluded.full_name,
  source_urls = excluded.source_urls,
  field_sources = public.directory_founders.field_sources || excluded.field_sources,
  verification_status = excluded.verification_status,
  last_verified_at = greatest(excluded.last_verified_at, public.directory_founders.last_verified_at);

insert into public.directory_startup_founders
  (startup_id, founder_id, role, source_urls, verification_status, last_verified_at)
select s.id, f.id, v.role, v.source_urls, 'verified', timestamptz '2026-12-07 00:00:00+00'
from (values
  ('phonepe', 'sameer-nigam', 'Co-founder', array['https://www.phonepe.com/about-us/']),
  ('phonepe', 'rahul-chari', 'Co-founder', array['https://www.phonepe.com/about-us/']),
  ('phonepe', 'burzin-engineer', 'Co-founder', array['https://www.phonepe.com/about-us/']),
  ('groww', 'lalit-keshre', 'Co-founder', array['https://groww.in/investor-relations/our-story']),
  ('groww', 'harsh-jain', 'Co-founder', array['https://groww.in/investor-relations/our-story']),
  ('groww', 'neeraj-singh', 'Co-founder', array['https://groww.in/investor-relations/our-story']),
  ('groww', 'ishan-bansal', 'Co-founder', array['https://groww.in/investor-relations/our-story']),
  ('swiggy', 'sriharsha-majety', 'Group CEO, Co-Founder', array['https://www.swiggy.com/corporate/profile-detail-page/'])
) as v(startup_slug, founder_slug, role, source_urls)
join public.directory_startups s on s.slug = v.startup_slug
join public.directory_founders f on f.slug = v.founder_slug
on conflict (startup_id, founder_id) do update set
  role = coalesce(excluded.role, public.directory_startup_founders.role),
  source_urls = excluded.source_urls,
  verification_status = excluded.verification_status,
  last_verified_at = greatest(excluded.last_verified_at, public.directory_startup_founders.last_verified_at);
