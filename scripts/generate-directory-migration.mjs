#!/usr/bin/env node
import { readFileSync, writeFileSync } from "node:fs";
import { isIP } from "node:net";
import { dirname, isAbsolute, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const defaultInput = resolve(root, "data/directory/iitm-incubation-portfolio.json");
const outputArg = process.argv[2];
const inputArg = process.argv[3];
if (!outputArg) {
  console.error("Usage: node scripts/generate-directory-migration.mjs <new-migration.sql> [directory-data.json]");
  process.exit(2);
}
const outputPath = isAbsolute(outputArg) ? outputArg : resolve(root, outputArg);
const migrationsPath = resolve(root, "supabase/migrations");
const relativeOutput = relative(migrationsPath, outputPath);
if (relativeOutput.startsWith(`..${sep}`) || relativeOutput === ".." || !outputPath.endsWith(".sql")) {
  throw new Error("Output must be a new .sql file inside supabase/migrations.");
}
const inputPath = inputArg ? resolve(root, inputArg) : defaultInput;
const relativeInput = relative(resolve(root, "data/directory"), inputPath);
if (relativeInput.startsWith(`..${sep}`) || relativeInput === ".." || !inputPath.endsWith(".json")) {
  throw new Error("Input must be a .json file inside data/directory.");
}

const data = JSON.parse(readFileSync(inputPath, "utf8"));
const pageUrls = {
  1: "https://rtbi.in/incubationiitm/portfolio.html",
  2: "https://rtbi.in/incubationiitm/portfolio/all-startups/page2.html",
  3: "https://rtbi.in/incubationiitm/portfolio/all-startups/page3.html",
};
const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const normalize = (text) => text.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const q = (value) => value == null ? "null" : `'${String(value).replaceAll("'", "''")}'`;
const arr = (values = []) => `array[${values.map(q).join(", ")}]::text[]`;
const json = (value = {}) => `${q(JSON.stringify(value))}::jsonb`;
const reviewedOn = data.reviewed_on;
if (!/^\d{4}-\d{2}-\d{2}$/.test(reviewedOn ?? "") || Number.isNaN(Date.parse(`${reviewedOn}T00:00:00Z`))) throw new Error("reviewed_on must be a valid YYYY-MM-DD date.");
const startups = Array.isArray(data.startups) ? data.startups : [];
if (!startups.length) throw new Error("No startup rows found.");

const startupSlugs = new Set();
const startupNames = new Set();
const startupDomains = new Set();
const founderRows = new Map();
const links = [];
const founderNameSlugs = new Map();
const founderProfileSlugs = new Map();
const relationshipKeys = new Set();
const publicUrl = (value, label) => {
  if (typeof value !== "string" || value.length > 500) throw new Error(`Invalid source URL for ${label}`);
  let url;
  try { url = new URL(value); } catch { throw new Error(`Invalid source URL for ${label}`); }
  if (url.protocol !== "https:" || url.username || url.password || url.port) throw new Error(`Unsafe source URL for ${label}`);
  return url.href;
};
const cleanSources = (sources, fallback, label) => {
  const list = Array.isArray(sources) ? sources : Array.isArray(fallback) ? fallback : fallback ? [fallback] : [];
  return [...new Set(list.map((source) => publicUrl(source, label)))].slice(0, 20);
};
const setFieldSource = (fieldSources, field, fallback) => {
  const sources = cleanSources(fieldSources?.[field], fallback, field);
  return sources.length ? [field, sources] : null;
};

for (const startup of startups) {
  if (!startup || !slugPattern.test(startup.slug ?? "")) throw new Error(`Invalid startup slug: ${startup?.slug}`);
  if (startupSlugs.has(startup.slug)) throw new Error(`Duplicate startup slug: ${startup.slug}`);
  startupSlugs.add(startup.slug);
  const nameKey = normalize(startup.name ?? "").replaceAll("-", "");
  if (!nameKey || startupNames.has(nameKey)) throw new Error(`Duplicate or invalid startup name: ${startup.name}`);
  if (startup.name.length > 120 || (startup.description && startup.description.length > 1000)) throw new Error(`Startup text exceeds database limits: ${startup.slug}`);
  for (const field of ["industry", "sub_industry", "city", "state"]) {
    if (startup[field] != null && (typeof startup[field] !== "string" || startup[field].trim().length < 2 || startup[field].trim().length > 80)) throw new Error(`Invalid ${field} for ${startup.slug}`);
  }
  startupNames.add(nameKey);
  const fallbackSource = pageUrls[startup.page] ?? data.source;
  const sourceUrls = cleanSources(startup.source_urls, fallbackSource, startup.slug);
  if (!sourceUrls.length) throw new Error(`No provenance URLs for ${startup.slug}`);
  const websiteUrl = startup.website_url ?? startup.website ?? null;
  if (websiteUrl && !/^https:\/\//i.test(websiteUrl)) throw new Error(`Invalid official website for ${startup.slug}`);
  if (websiteUrl) {
    const website = publicUrl(websiteUrl, startup.slug);
    const host = new URL(website).hostname.toLowerCase();
    if (website.length > 300 || !host.includes(".") || host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") || isIP(host)) throw new Error(`Website must use a public domain name for ${startup.slug}`);
    const domain = host.replace(/^www\./, "");
    if (startupDomains.has(domain)) throw new Error(`Duplicate website domain: ${domain}`);
    startupDomains.add(domain);
  }
  if (startup.description && /[^\s@]+@[^\s@]+\.[^\s@]+/.test(startup.description)) throw new Error(`Contact detail in ${startup.slug}`);
  if (!Array.isArray(startup.founders)) throw new Error(`Founders must be an array for ${startup.slug}`);
  const founderSeeds = startup.founders.map((founder) => typeof founder === "string" ? { full_name: founder } : founder);
  if (founderSeeds.length === 0) throw new Error(`No supported founder records for ${startup.slug}`);
  const startupFieldSources = Object.fromEntries([
    setFieldSource(startup.field_sources, "name", sourceUrls[0]),
    ...(startup.description == null ? [] : [setFieldSource(startup.field_sources, "description", sourceUrls[0])]),
    ...["website_url", "industry", "sub_industry", "city", "state", "founded_year", "stage"].filter((field) => (field === "website_url" ? websiteUrl : startup[field]) != null).map((field) => setFieldSource(startup.field_sources, field, sourceUrls[0])),
  ].filter(Boolean));
  const startupSourceUrls = cleanSources(startup.source_urls, sourceUrls, startup.slug);
  const verificationStatus = startup.verification_status ?? "verified";
  if (!["verified", "unverified", "needs_review"].includes(verificationStatus)) throw new Error(`Invalid verification status for ${startup.slug}`);
  if (verificationStatus === "verified" && !startupSourceUrls.length) throw new Error(`Verified startup needs source evidence: ${startup.slug}`);
  if (startup.stage != null && !["Pre-seed", "Seed", "Series A", "Series B and later", "Bootstrapped", "Public", "Acquired"].includes(startup.stage)) throw new Error(`Invalid startup stage for ${startup.slug}`);
  if (startup.founded_year != null && (!Number.isInteger(startup.founded_year) || startup.founded_year < 1900 || startup.founded_year > 2100)) throw new Error(`Invalid founding year for ${startup.slug}`);
  startup._sourceUrls = startupSourceUrls;
  startup._fieldSources = startupFieldSources;
  startup._status = verificationStatus;

  for (const founderSeed of founderSeeds) {
    const fullName = founderSeed?.full_name;
    const founderSlug = founderSeed?.slug ?? normalize(fullName ?? "");
    if (typeof fullName !== "string" || fullName.length < 2 || fullName.length > 120 || !slugPattern.test(founderSlug)) throw new Error(`Invalid founder identity in ${startup.slug}`);
    if (founderSeed.bio && (founderSeed.bio.length > 1500 || /[^\s@]+@[^\s@]+\.[^\s@]+/.test(founderSeed.bio))) throw new Error(`Invalid or private contact detail in founder bio: ${fullName}`);
    const founderNameKey = normalize(fullName).replaceAll("-", "");
    const priorSlug = founderNameSlugs.get(founderNameKey);
    if (priorSlug && priorSlug !== founderSlug) throw new Error(`Possible duplicate founder name needs one canonical slug: ${fullName}`);
    founderNameSlugs.set(founderNameKey, founderSlug);
    if (founderSeed.linkedin_url) {
      const linkedin = publicUrl(founderSeed.linkedin_url, fullName);
      if (!/^https:\/\/(?:[a-z0-9-]+\.)*linkedin\.com\/in\//i.test(linkedin)) throw new Error(`Founder LinkedIn URL must be a personal profile for ${fullName}`);
      const oldSlug = founderProfileSlugs.get(linkedin.toLowerCase().replace(/^https:\/\/(www\.)?linkedin\.com\//, "").replace(/[?#].*$/, "").replace(/\/$/, ""));
      if (oldSlug && oldSlug !== founderSlug) throw new Error(`Duplicate founder LinkedIn profile: ${fullName}`);
      founderProfileSlugs.set(linkedin.toLowerCase().replace(/^https:\/\/(www\.)?linkedin\.com\//, "").replace(/[?#].*$/, "").replace(/\/$/, ""), founderSlug);
    }
    const founderSources = cleanSources(founderSeed.source_urls, sourceUrls, fullName);
    const founderFieldSources = Object.fromEntries([
      setFieldSource(founderSeed.field_sources, "full_name", founderSources[0]),
      ...["bio", "linkedin_url", "city", "state", "country"].filter((field) => founderSeed[field] != null).map((field) => setFieldSource(founderSeed.field_sources, field, founderSources[0])),
    ].filter(Boolean));
    const previous = founderRows.get(founderSlug);
    if (previous && previous.fullName !== fullName) throw new Error(`Founder slug collision: ${previous.fullName} / ${fullName}`);
    if (previous) {
      previous.sourceUrls = [...new Set([...previous.sourceUrls, ...founderSources])].slice(0, 20);
      previous.fieldSources = { ...previous.fieldSources, ...founderFieldSources };
      previous.bio ??= founderSeed.bio ?? null;
      previous.linkedinUrl ??= founderSeed.linkedin_url ?? null;
      previous.city ??= founderSeed.city ?? null;
      previous.state ??= founderSeed.state ?? null;
      previous.country ??= founderSeed.country ?? null;
    } else {
      founderRows.set(founderSlug, {
        slug: founderSlug, fullName, bio: founderSeed.bio ?? null, linkedinUrl: founderSeed.linkedin_url ?? null,
        otherProfileUrls: cleanSources(founderSeed.other_profile_urls, [], fullName), city: founderSeed.city ?? null,
        state: founderSeed.state ?? null, country: founderSeed.country ?? null, sourceUrls: founderSources,
        fieldSources: founderFieldSources, status: founderSeed.verification_status ?? verificationStatus,
      });
    }
    const relationshipKey = `${startup.slug}:${founderSlug}`;
    if (relationshipKeys.has(relationshipKey)) throw new Error(`Duplicate founder-startup relationship: ${startup.slug} / ${fullName}`);
    relationshipKeys.add(relationshipKey);
    const role = founderSeed.role ?? "Founder";
    if (role && (role.length < 2 || role.length > 120)) throw new Error(`Invalid founder role for ${fullName}`);
    links.push({ startupSlug: startup.slug, founderSlug, role, sourceUrls: cleanSources(founderSeed.relationship_source_urls, founderSources, `${fullName} relationship`) });
  }
}

const startupRows = startups.map((startup) => `  (${[
  q(startup.slug), q(startup.name), q(startup.description), q(startup.website_url ?? startup.website ?? null), q(startup.industry), q(startup.sub_industry),
  q(startup.city), q(startup.state), q(startup.founded_year), q(startup.stage), arr(startup._sourceUrls), json(startup._fieldSources),
  q(startup._status), q(reviewedOn),
].join(", ")})`).join(",\n");
const foundersSqlRows = [...founderRows.values()].map((founder) => `  (${[
  q(founder.slug), q(founder.fullName), q(founder.bio), q(founder.linkedinUrl), arr(founder.otherProfileUrls), q(founder.city), q(founder.state), q(founder.country),
  arr(founder.sourceUrls), json(founder.fieldSources), q(founder.status), q(reviewedOn),
].join(", ")})`).join(",\n");
const linkRows = links.map((link) => `  (${[q(link.startupSlug), q(link.founderSlug), q(link.role), arr(link.sourceUrls)].join(", ")})`).join(",\n");
const sql = `-- Generated from ${relative(root, inputPath).replaceAll("\\", "/")}.
-- Additive and idempotent: existing records and founder email-discovery data are preserved.
-- Unknown facts remain NULL; field_sources records the evidence used for populated fields.
-- Rebuild with: node scripts/generate-directory-migration.mjs supabase/migrations/<new-file>.sql ${relative(root, inputPath).replaceAll("\\", "/")}

begin;
create temporary table rf_seed_startups (
  slug text, name text, description text, website_url text, industry text, sub_industry text,
  city text, state text, founded_year smallint, stage text, source_urls text[], field_sources jsonb,
  verification_status text, reviewed_on date
);
insert into rf_seed_startups values
${startupRows};

create temporary table rf_seed_founders (
  slug text, full_name text, bio text, linkedin_url text, other_profile_urls text[], city text, state text, country text,
  source_urls text[], field_sources jsonb, verification_status text, reviewed_on date
);
insert into rf_seed_founders values
${foundersSqlRows};

create temporary table rf_seed_links (
  startup_slug text, founder_slug text, role text, source_urls text[]
);
insert into rf_seed_links values
${linkRows};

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
select s.id, f.id, seed.role, seed.source_urls, 'verified', timestamptz '${reviewedOn} 00:00:00+00'
from rf_seed_links seed join public.directory_startups s on s.slug = seed.startup_slug join public.directory_founders f on f.slug = seed.founder_slug
on conflict (startup_id, founder_id) do update set
  role = coalesce(excluded.role, directory_startup_founders.role),
  source_urls = (select coalesce(array_agg(distinct source), '{}'::text[]) from unnest(directory_startup_founders.source_urls || excluded.source_urls) source),
  verification_status = case when directory_startup_founders.verification_status = 'verified' or excluded.verification_status = 'verified' then 'verified' else excluded.verification_status end,
  last_verified_at = greatest(directory_startup_founders.last_verified_at, excluded.last_verified_at);

notify pgrst, 'reload schema';
drop table rf_seed_links; drop table rf_seed_founders; drop table rf_seed_startups;
commit;
`;
writeFileSync(outputPath, sql, { flag: "wx" });
console.log(JSON.stringify({ output: relative(root, outputPath), input: relative(root, inputPath), startups: startups.length, uniqueFounders: founderRows.size, founderStartupLinks: links.length }, null, 2));
