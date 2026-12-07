-- ============================================================================
-- ReachForge Set 7A follow-up: put the Meesho website on an official source.
--
-- Apply after 20261207150000_seed_indian_startups.sql. That migration is already applied in real
-- projects and is NOT edited; this one corrects the record going forward.
--
-- What was wrong. The seed recorded website_url = https://www.meesho.com but cited a Y Combinator
-- jobs page as the only evidence for it. That is a weak, third-party source for a company's own address.
--
-- Evidence now used (read on 2026-12-07). Meesho Limited's own filing to the National Stock Exchange of
-- India, dated 10 February 2026 and signed by its Company Secretary, prints "W: www.meesho.com" in the
-- company letterhead. Meesho's IPO investor notice names the same site. So the stored value was already
-- correct; its provenance was not.
--   https://nsearchives.nseindia.com/corporate/MEESHO_10022026142953_MLInvestormeet10022026.pdf
--
-- Scope. Only the Meesho row is touched, and only these columns: website_url (same value, re-stated),
-- source_urls (the filing is added, nothing is removed), field_sources.website_url (now the filing),
-- and notes (one sentence appended). Every other column and every other record is left alone. The record
-- stays verified: last_verified_at is unchanged and source_urls only grows.
--
-- Safe to run more than once: the WHERE clause only matches while something still needs changing, so a
-- second run updates nothing (and does not bump updated_at).
-- ============================================================================

update public.directory_startups
set
  website_url = 'https://www.meesho.com',
  source_urls = case
    when source_urls @> array['https://nsearchives.nseindia.com/corporate/MEESHO_10022026142953_MLInvestormeet10022026.pdf']
      then source_urls
    else source_urls || array['https://nsearchives.nseindia.com/corporate/MEESHO_10022026142953_MLInvestormeet10022026.pdf']
  end,
  field_sources = jsonb_set(
    field_sources,
    '{website_url}',
    jsonb_build_array('https://nsearchives.nseindia.com/corporate/MEESHO_10022026142953_MLInvestormeet10022026.pdf')
  ),
  notes = case
    when coalesce(notes, '') like '%Website confirmed%' then notes
    else concat_ws(' ', notes,
      'Website confirmed on 2026-12-07 from the website line on the stock-exchange filing letterhead of Meesho Limited (www.meesho.com); this replaces the earlier Y Combinator profile as the source for the website.')
  end
where slug = 'meesho'
  and (
    website_url is distinct from 'https://www.meesho.com'
    or not (source_urls @> array['https://nsearchives.nseindia.com/corporate/MEESHO_10022026142953_MLInvestormeet10022026.pdf'])
    or field_sources -> 'website_url'
         is distinct from jsonb_build_array('https://nsearchives.nseindia.com/corporate/MEESHO_10022026142953_MLInvestormeet10022026.pdf')
  );
