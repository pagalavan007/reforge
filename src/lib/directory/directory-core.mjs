/**
 * Startup / founder directory data access (Set 7A). Pure JavaScript with the Supabase client passed in,
 * so the same code runs with the signed-in person's session (reads) or the server-side service-role
 * client (writes), and can be unit-tested with a fake client. Same pattern as the dashboard queries.
 *
 * SECURITY
 *  - Reads go through whatever client the caller passes. With a session client, Row Level Security
 *    applies: signed-in people can read, signed-out visitors see nothing.
 *  - Writes (upsert*) must only ever be given the service-role client created in ./admin.ts. Nothing
 *    in this file reads an environment variable or creates a client.
 *
 * DATA QUALITY
 *  - Validation mirrors the database CHECK constraints so problems are reported before a round trip.
 *    The database is still the authority: a constraint it enforces cannot be bypassed from here.
 *  - Unknown input keys are rejected. There is no email, phone or contact field, so a guessed address
 *    cannot be smuggled in as an extra property, and text that looks like an email address is refused.
 *  - Updates are safe: an update never replaces a stored value with an empty one, never removes
 *    sources, and an "unverified" input never downgrades a record that is already verified.
 *  - "verified" is only accepted together with a verification date and at least one source URL, and a
 *    verification date in the future is refused.
 */

export const DIRECTORY_TABLES = {
  startups: "directory_startups",
  founders: "directory_founders",
  links: "directory_startup_founders",
};

/** Read-only views (Set 7B). Created by 20261207170000_directory_founder_discovery.sql. */
export const DIRECTORY_VIEWS = {
  founderCards: "directory_founder_cards",
};
export const DISCOVERY_FILTER_OPTIONS_FUNCTION = "directory_discovery_filter_options";

export const VERIFICATION_STATUSES = ["unverified", "verified", "needs_review"];
export const COMPANY_STAGES = ["Pre-seed", "Seed", "Series A", "Series B and later", "Bootstrapped", "Public", "Acquired"];

export const DEFAULT_LIMIT = 20;
export const MAX_LIMIT = 100;

// Explicit column lists: the generated search_vector (large, internal) is never transferred.
const STARTUP_COLUMNS =
  "id, slug, name, description, website_url, linkedin_url, other_profile_urls, industry, sub_industry, city, state, country, founded_year, stage, source_urls, field_sources, verification_status, last_verified_at, notes, name_key, website_domain, created_at, updated_at";
const FOUNDER_COLUMNS =
  "id, slug, full_name, bio, linkedin_url, other_profile_urls, city, state, country, source_urls, field_sources, verification_status, last_verified_at, name_key, linkedin_key, created_at, updated_at";
const LINK_COLUMNS = "startup_id, founder_id, role, source_urls, verification_status, last_verified_at, created_at, updated_at";
const LINK_EMBED_COLUMNS = "role, source_urls, verification_status, last_verified_at";

/* ------------------------------------------------------------------ keys (mirror the generated SQL columns) */

/** Lower-cased text with everything but letters and digits removed. Mirrors directory_*.name_key. */
export function normalizeNameKey(value) {
  return String(value ?? "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
}

/** Host of a URL without "www.", lower-cased, or null. Mirrors directory_startups.website_domain. */
export function websiteDomain(url) {
  if (typeof url !== "string") return null;
  const match = /^https?:\/\/([^/?#:]+)/i.exec(url.trim());
  return match ? match[1].toLowerCase().replace(/^www\./, "") : null;
}

/** LinkedIn path without host, query, fragment or trailing slash, lower-cased, or null. Mirrors linkedin_key. */
export function linkedinKey(url) {
  if (typeof url !== "string") return null;
  const trimmed = url.trim();
  if (!/^https?:\/\/([a-z0-9-]+\.)*linkedin\.com\//i.test(trimmed)) return null;
  const path = trimmed
    .replace(/^https?:\/\/([a-z0-9-]+\.)*linkedin\.com\//i, "")
    .replace(/[?#].*$/, "")
    .replace(/\/+$/, "")
    .toLowerCase();
  return path || null;
}

/* ------------------------------------------------------------------ errors */

/**
 * Sorts a Supabase/Postgres error into a failure reason:
 *  "duplicate"   a unique index refused the row (23505)
 *  "invalid"     a CHECK/NOT NULL/FK/type rule refused the row (23514, 23502, 23503, 22xxx)
 *  "session"     not signed in or not allowed (expired JWT, 401, 42501)
 *  "unavailable" the table or column does not exist yet (migration not applied)
 *  "error"       anything else
 */
export function classifyDirectoryError(error) {
  const e = typeof error === "object" && error !== null ? error : {};
  const text = String(e.message ?? "").toLowerCase();
  const code = String(e.code ?? "");
  const status = Number(e.status ?? e.statusCode ?? 0);

  if (code === "23505") return "duplicate";
  if (code === "23514" || code === "23502" || code === "23503" || code.startsWith("22")) return "invalid";
  if (
    code === "PGRST301" ||
    code === "PGRST303" ||
    code === "42501" ||
    status === 401 ||
    status === 403 ||
    text.includes("jwt expired") ||
    text.includes("invalid jwt")
  ) {
    return "session";
  }
  if (
    code === "42P01" ||
    code === "42703" ||
    code === "PGRST205" ||
    code === "PGRST204" ||
    code === "PGRST200" ||
    (text.includes("relation") && text.includes("does not exist")) ||
    (text.includes("column") && text.includes("does not exist")) ||
    (text.includes("could not find") && (text.includes("table") || text.includes("column")))
  ) {
    return "unavailable";
  }
  return "error";
}

const MESSAGES = {
  invalid: "That record was refused because it breaks a data rule.",
  duplicate: "A matching record already exists.",
  unavailable: "The directory is not set up yet. Apply the Set 7A and Set 7B migrations first.",
  session: "Your sign-in is no longer valid, or you do not have access to this data.",
  error: "Something went wrong while reading or writing the directory.",
};

function failure(reason, extra = {}) {
  return { ok: false, reason, message: MESSAGES[reason] ?? MESSAGES.error, ...extra };
}

function fromError(error) {
  return failure(classifyDirectoryError(error));
}

/* ------------------------------------------------------------------ validation */

const SLUG_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const URL_RE = /^https?:\/\/[^\s]+$/i;
const LINKEDIN_COMPANY_RE = /^https?:\/\/([a-z0-9-]+\.)*linkedin\.com\/(company|school|showcase)\/[^\s]+$/i;
const LINKEDIN_PERSON_RE = /^https?:\/\/([a-z0-9-]+\.)*linkedin\.com\/in\/[^\s]+$/i;
const EMAIL_SHAPED_RE = /[^\s@]+@[^\s@]+\.[^\s@]+/;
const FIELD_KEY_RE = /^[a-z][a-z0-9_]*$/;

const STARTUP_KEYS = [
  "slug", "name", "description", "website_url", "linkedin_url", "other_profile_urls", "industry", "sub_industry",
  "city", "state", "founded_year", "stage", "source_urls", "field_sources", "verification_status", "last_verified_at", "notes",
];
const FOUNDER_KEYS = [
  "slug", "full_name", "bio", "linkedin_url", "other_profile_urls", "city", "state", "country",
  "source_urls", "field_sources", "verification_status", "last_verified_at",
];
const LINK_KEYS = ["startup_slug", "founder_slug", "role", "source_urls", "verification_status", "last_verified_at"];

/** Largest verification date still accepted: one day ahead of "now" covers clock and timezone skew. */
function latestAllowedVerificationTime(now = Date.now()) {
  return now + 24 * 60 * 60 * 1000;
}

class Checker {
  constructor(input, allowedKeys) {
    this.errors = [];
    this.value = {};
    this.input = input;
    if (typeof input !== "object" || input === null || Array.isArray(input)) {
      this.errors.push("Input must be an object.");
      this.input = {};
      return;
    }
    for (const key of Object.keys(input)) {
      if (!allowedKeys.includes(key)) this.errors.push(`Unknown field "${key}" is not accepted.`);
    }
  }

  has(key) {
    return this.input[key] !== undefined;
  }

  /** Optional text: undefined = not provided, null or blank = explicitly empty (stored as null). */
  text(key, { min = 1, max, noEmail = false } = {}) {
    if (!this.has(key)) return;
    const raw = this.input[key];
    if (raw === null) return void (this.value[key] = null);
    if (typeof raw !== "string") return void this.errors.push(`${key} must be text.`);
    const t = raw.trim();
    if (t === "") return void (this.value[key] = null);
    if (t.length < min || t.length > max) return void this.errors.push(`${key} must be ${min} to ${max} characters.`);
    if (noEmail && EMAIL_SHAPED_RE.test(t)) return void this.errors.push(`${key} must not contain an email address.`);
    this.value[key] = t;
  }

  required(key, opts) {
    if (!this.has(key) || this.input[key] === null || (typeof this.input[key] === "string" && !this.input[key].trim())) {
      this.errors.push(`${key} is required.`);
      return;
    }
    this.text(key, opts);
  }

  url(key, { max = 300, pattern = URL_RE, label = "an http(s) URL" } = {}) {
    if (!this.has(key)) return;
    const raw = this.input[key];
    if (raw === null) return void (this.value[key] = null);
    if (typeof raw !== "string") return void this.errors.push(`${key} must be text.`);
    const t = raw.trim();
    if (t === "") return void (this.value[key] = null);
    if (t.length > max || !pattern.test(t)) return void this.errors.push(`${key} must be ${label}.`);
    this.value[key] = t;
  }

  urlList(key, maxItems) {
    if (!this.has(key)) return;
    const raw = this.input[key];
    if (!Array.isArray(raw)) return void this.errors.push(`${key} must be a list of URLs.`);
    const cleaned = [];
    for (const item of raw) {
      const t = typeof item === "string" ? item.trim() : "";
      if (!t || t.length > 500 || !URL_RE.test(t)) return void this.errors.push(`${key} must contain only http(s) URLs.`);
      if (!cleaned.includes(t)) cleaned.push(t);
    }
    if (cleaned.length > maxItems) return void this.errors.push(`${key} may hold at most ${maxItems} URLs.`);
    this.value[key] = cleaned;
  }

  fieldSources(key) {
    if (!this.has(key)) return;
    const raw = this.input[key];
    if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
      return void this.errors.push(`${key} must be an object of field name to URL list.`);
    }
    const cleaned = {};
    for (const [field, urls] of Object.entries(raw)) {
      if (!FIELD_KEY_RE.test(field)) return void this.errors.push(`${key} has an invalid field name "${field}".`);
      if (!Array.isArray(urls) || urls.length < 1 || urls.length > 10) {
        return void this.errors.push(`${key}.${field} must list 1 to 10 URLs.`);
      }
      const list = [];
      for (const u of urls) {
        const t = typeof u === "string" ? u.trim() : "";
        if (!t || t.length > 500 || !URL_RE.test(t)) return void this.errors.push(`${key}.${field} must contain only http(s) URLs.`);
        if (!list.includes(t)) list.push(t);
      }
      cleaned[field] = list;
    }
    this.value[key] = cleaned;
  }

  status(key = "verification_status") {
    if (!this.has(key)) return;
    const raw = this.input[key];
    if (!VERIFICATION_STATUSES.includes(raw)) {
      return void this.errors.push(`${key} must be one of ${VERIFICATION_STATUSES.join(", ")}.`);
    }
    this.value[key] = raw;
  }

  verifiedAt(key = "last_verified_at", now = Date.now()) {
    if (!this.has(key)) return;
    const raw = this.input[key];
    if (raw === null) return void (this.value[key] = null);
    const time = raw instanceof Date ? raw.getTime() : typeof raw === "string" ? Date.parse(raw) : NaN;
    if (Number.isNaN(time)) return void this.errors.push(`${key} must be a valid date.`);
    if (time > latestAllowedVerificationTime(now)) return void this.errors.push(`${key} cannot be in the future.`);
    this.value[key] = new Date(time).toISOString();
  }

  slug(key = "slug") {
    this.required(key, { min: 2, max: 80 });
    if (this.value[key] !== undefined && this.value[key] !== null && !SLUG_RE.test(this.value[key])) {
      this.errors.push(`${key} must be lower-case letters, digits and single hyphens.`);
    }
  }

  done() {
    return this.errors.length ? { ok: false, errors: this.errors } : { ok: true, value: this.value };
  }
}

/** "verified" needs a verification date and at least one source URL (same rule as the database CHECK). */
export function verifiedEvidenceProblem(record) {
  if (record?.verification_status !== "verified") return null;
  if (!record.last_verified_at) return "A verified record needs last_verified_at.";
  if (!Array.isArray(record.source_urls) || record.source_urls.length < 1) return "A verified record needs at least one source URL.";
  return null;
}

/** Validates a startup write. With `partial: true` the evidence rule is left to the merged record. */
export function validateStartupInput(input, { partial = false, now = Date.now() } = {}) {
  const c = new Checker(input, STARTUP_KEYS);
  c.slug();
  c.required("name", { min: 1, max: 120 });
  c.text("description", { max: 1000, noEmail: true });
  c.url("website_url");
  c.url("linkedin_url", { pattern: LINKEDIN_COMPANY_RE, label: "a LinkedIn company page URL" });
  c.urlList("other_profile_urls", 10);
  c.text("industry", { min: 2, max: 80 });
  c.text("sub_industry", { min: 2, max: 80 });
  c.text("city", { min: 2, max: 80 });
  c.text("state", { min: 2, max: 80 });
  if (c.has("founded_year")) {
    const y = input.founded_year;
    if (y === null) c.value.founded_year = null;
    else if (!Number.isInteger(y) || y < 1900 || y > 2100) c.errors.push("founded_year must be a whole year from 1900 to 2100.");
    else c.value.founded_year = y;
  }
  if (c.has("stage")) {
    if (input.stage === null) c.value.stage = null;
    else if (!COMPANY_STAGES.includes(input.stage)) c.errors.push(`stage must be one of ${COMPANY_STAGES.join(", ")}.`);
    else c.value.stage = input.stage;
  }
  c.urlList("source_urls", 20);
  c.fieldSources("field_sources");
  c.status();
  c.verifiedAt("last_verified_at", now);
  c.text("notes", { max: 600, noEmail: true });
  const result = c.done();
  if (result.ok && !partial) {
    const problem = verifiedEvidenceProblem(result.value);
    if (problem) return { ok: false, errors: [problem] };
  }
  return result;
}

export function validateFounderInput(input, { partial = false, now = Date.now() } = {}) {
  const c = new Checker(input, FOUNDER_KEYS);
  c.slug();
  c.required("full_name", { min: 2, max: 120 });
  c.text("bio", { max: 1500, noEmail: true });
  c.url("linkedin_url", { pattern: LINKEDIN_PERSON_RE, label: "a LinkedIn personal profile URL (/in/...)" });
  c.urlList("other_profile_urls", 10);
  c.text("city", { min: 2, max: 80 });
  c.text("state", { min: 2, max: 80 });
  c.text("country", { min: 2, max: 80 });
  c.urlList("source_urls", 20);
  c.fieldSources("field_sources");
  c.status();
  c.verifiedAt("last_verified_at", now);
  const result = c.done();
  if (result.ok && !partial) {
    const problem = verifiedEvidenceProblem(result.value);
    if (problem) return { ok: false, errors: [problem] };
  }
  return result;
}

export function validateLinkInput(input, { partial = false, now = Date.now() } = {}) {
  const c = new Checker(input, LINK_KEYS);
  c.slug("startup_slug");
  c.slug("founder_slug");
  c.text("role", { min: 2, max: 120 });
  c.urlList("source_urls", 20);
  c.status();
  c.verifiedAt("last_verified_at", now);
  const result = c.done();
  if (result.ok && !partial) {
    const problem = verifiedEvidenceProblem(result.value);
    if (problem) return { ok: false, errors: [problem] };
  }
  return result;
}

/* ------------------------------------------------------------------ reads */

function clampInt(value, fallback, min, max) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.trunc(n)));
}

/** Escapes LIKE wildcards so user text is matched literally by ilike. */
export function escapeLike(value) {
  return String(value).replace(/[\\%_]/g, "\\$&");
}

function cleanSearch(value) {
  if (typeof value !== "string") return null;
  const t = value.trim().slice(0, 200);
  return t || null;
}

function applyCommon(query, filters, textColumns) {
  const search = cleanSearch(filters.search);
  if (search) query = query.textSearch("search_vector", search, { type: "websearch", config: "simple" });
  for (const [filterKey, column] of textColumns) {
    const v = typeof filters[filterKey] === "string" ? filters[filterKey].trim() : "";
    if (v) query = query.ilike(column, escapeLike(v));
  }
  if (filters.verifiedOnly === true) query = query.eq("verification_status", "verified");
  return query;
}

/** One page of startups. Resolves to DirectoryResult<{ items, total }>. */
export async function listStartups(supabase, filters = {}) {
  try {
    const limit = clampInt(filters.limit, DEFAULT_LIMIT, 1, MAX_LIMIT);
    const offset = clampInt(filters.offset, 0, 0, 1_000_000);
    let query = supabase.from(DIRECTORY_TABLES.startups).select(STARTUP_COLUMNS, { count: "exact" });
    query = applyCommon(query, filters, [
      ["industry", "industry"],
      ["subIndustry", "sub_industry"],
      ["state", "state"],
      ["city", "city"],
    ]);
    if (COMPANY_STAGES.includes(filters.stage)) query = query.eq("stage", filters.stage);
    const { data, error, count } = await query.order("name", { ascending: true }).range(offset, offset + limit - 1);
    if (error) return fromError(error);
    return { ok: true, data: { items: Array.isArray(data) ? data : [], total: typeof count === "number" ? count : null } };
  } catch {
    return failure("error");
  }
}

/** One page of founders. Resolves to DirectoryResult<{ items, total }>. */
export async function listFounders(supabase, filters = {}) {
  try {
    const limit = clampInt(filters.limit, DEFAULT_LIMIT, 1, MAX_LIMIT);
    const offset = clampInt(filters.offset, 0, 0, 1_000_000);
    let query = supabase.from(DIRECTORY_TABLES.founders).select(FOUNDER_COLUMNS, { count: "exact" });
    query = applyCommon(query, filters, [
      ["state", "state"],
      ["city", "city"],
    ]);
    const { data, error, count } = await query.order("full_name", { ascending: true }).range(offset, offset + limit - 1);
    if (error) return fromError(error);
    return { ok: true, data: { items: Array.isArray(data) ? data : [], total: typeof count === "number" ? count : null } };
  } catch {
    return failure("error");
  }
}

/* ------------------------------------------------------------------ founder discovery (Set 7B) */

// Explicit column list for the founder_cards view: the generated search_vector is never transferred.
const FOUNDER_CARD_COLUMNS =
  "startup_id, founder_id, role, link_source_urls, link_verification_status, link_last_verified_at, founder_slug, full_name, founder_linkedin_url, founder_other_profile_urls, founder_city, founder_state, founder_country, founder_source_urls, founder_verification_status, founder_last_verified_at, startup_slug, startup_name, startup_description, startup_website_url, startup_linkedin_url, industry, sub_industry, startup_city, startup_state, founded_year, stage, startup_source_urls, startup_verification_status, startup_last_verified_at";

const MAX_SEARCH_TERMS = 8;
// Profile matching needs a broader OR query than interactive search to avoid the old eight-keyword truncation.
const MAX_PROFILE_SEARCH_TERMS = 32;
const MAX_SEARCH_TERM_LENGTH = 40;

/**
 * Turns what a person typed into a Postgres prefix tsquery such as "razor:* & fin:*".
 * Only letters and digits survive, so no tsquery operator or quote can be injected, and every word matches
 * as a prefix (typing "razor" finds Razorpay). Words are AND-ed. Returns null when nothing searchable is left.
 */
export function buildPrefixTsQuery(search, operator = "and", maxTerms = MAX_SEARCH_TERMS) {
  const values = Array.isArray(search) ? search : [search];
  const words = values.filter((value) => typeof value === "string").flatMap((value) => value.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []);
  const cap = Number.isInteger(maxTerms) ? Math.max(1, Math.min(MAX_PROFILE_SEARCH_TERMS, maxTerms)) : MAX_SEARCH_TERMS;
  const terms = [...new Set(words.map((w) => w.slice(0, MAX_SEARCH_TERM_LENGTH)))].slice(0, cap);
  return terms.length ? terms.map((t) => `${t}:*`).join(operator === "or" ? " | " : " & ") : null;
}

/** Groups the "other founders of this startup" rows by startup id. */
function groupTeammates(rows) {
  const byStartup = {};
  for (const row of Array.isArray(rows) ? rows : []) {
    if (!row || typeof row.startup_id !== "string") continue;
    (byStartup[row.startup_id] ??= []).push({
      startup_id: row.startup_id,
      founder_slug: row.founder_slug,
      full_name: row.full_name,
      role: row.role ?? null,
    });
  }
  return byStartup;
}

/**
 * One page of founder cards: a founder AT a startup, searched and filtered together.
 * Search matches word prefixes across founder name, startup name, role, industry, location and descriptions;
 * the industry, state, city and stage filters are exact (case-insensitive) matches on the STARTUP and combine
 * with the search using AND. Results are ordered alphabetically (founder, then startup): this is a plain
 * directory listing, not a ranking. Resolves to DirectoryResult<{ items, total, teammates, teammatesLoaded }>.
 */
export async function listFounderCards(supabase, filters = {}) {
  try {
    const limit = clampInt(filters.limit, DEFAULT_LIMIT, 1, MAX_LIMIT);
    const offset = clampInt(filters.offset, 0, 0, 1_000_000);

    const rawSearch = cleanSearch(filters.search);
    const searchAny = Array.isArray(filters.searchAny) ? filters.searchAny : [];
    const tsQuery = rawSearch ? buildPrefixTsQuery(rawSearch) : searchAny.length ? buildPrefixTsQuery(searchAny, "or", MAX_PROFILE_SEARCH_TERMS) : null;
    // Something was typed but nothing in it is searchable (for example "!!!"): nothing can match.
    if ((rawSearch || searchAny.length) && !tsQuery) return { ok: true, data: { items: [], total: 0, teammates: {}, teammatesLoaded: true } };

    let query = supabase.from(DIRECTORY_VIEWS.founderCards).select(FOUNDER_CARD_COLUMNS, { count: "exact" });
    if (tsQuery) query = query.textSearch("search_vector", tsQuery, { config: "simple" });
    for (const [filterKey, column] of [
      ["industry", "industry"],
      ["state", "startup_state"],
      ["city", "startup_city"],
    ]) {
      const v = typeof filters[filterKey] === "string" ? filters[filterKey].trim() : "";
      if (v) query = query.ilike(column, escapeLike(v));
    }
    if (COMPANY_STAGES.includes(filters.stage)) query = query.eq("stage", filters.stage);

    const { data, error, count } = await query
      .order("full_name", { ascending: true })
      .order("startup_name", { ascending: true })
      .order("founder_id", { ascending: true })
      .order("startup_id", { ascending: true })
      .range(offset, offset + limit - 1);
    if (error) return fromError(error);

    const items = Array.isArray(data) ? data : [];
    const total = typeof count === "number" ? count : null;

    // Every founder of the startups on this page, in one extra bounded query, so each card can name its co-founders.
    let teammates = {};
    let teammatesLoaded = true;
    const startupIds = [...new Set(items.map((item) => item.startup_id))];
    if (startupIds.length) {
      const mates = await supabase
        .from(DIRECTORY_VIEWS.founderCards)
        .select("startup_id, founder_slug, full_name, role")
        .in("startup_id", startupIds)
        .order("full_name", { ascending: true });
      if (mates.error) teammatesLoaded = false;
      else teammates = groupTeammates(mates.data);
    }
    return { ok: true, data: { items, total, teammates, teammatesLoaded } };
  } catch {
    return failure("error");
  }
}

/** Turns the rows of directory_discovery_filter_options() into sorted dropdown values. Stages keep their natural order. */
export function shapeFilterOptions(rows) {
  const buckets = { industry: new Set(), state: new Set(), city: new Set(), stage: new Set() };
  for (const row of Array.isArray(rows) ? rows : []) {
    const value = typeof row?.value === "string" ? row.value.trim() : "";
    if (value && Object.hasOwn(buckets, row?.kind)) buckets[row.kind].add(value);
  }
  const sorted = (set) => [...set].sort((a, b) => a.localeCompare(b, "en"));
  return {
    industries: sorted(buckets.industry),
    states: sorted(buckets.state),
    cities: sorted(buckets.city),
    stages: COMPANY_STAGES.filter((stage) => buckets.stage.has(stage)),
  };
}

/** The values the discovery filters can offer. Resolves to DirectoryResult<{ industries, states, cities, stages }>. */
export async function listDiscoveryFilterOptions(supabase) {
  try {
    const { data, error } = await supabase.rpc(DISCOVERY_FILTER_OPTIONS_FUNCTION);
    if (error) return fromError(error);
    return { ok: true, data: shapeFilterOptions(data) };
  } catch {
    return failure("error");
  }
}

function flattenFounderLink(row) {
  const { founder, ...link } = row;
  if (!founder) return null;
  return {
    ...founder,
    role: link.role ?? null,
    link_source_urls: link.source_urls ?? [],
    link_verification_status: link.verification_status ?? "unverified",
    link_last_verified_at: link.last_verified_at ?? null,
  };
}

function flattenStartupLink(row) {
  const { startup, ...link } = row;
  if (!startup) return null;
  return {
    ...startup,
    role: link.role ?? null,
    link_source_urls: link.source_urls ?? [],
    link_verification_status: link.verification_status ?? "unverified",
    link_last_verified_at: link.last_verified_at ?? null,
  };
}

/** A startup with its founders (and each person's role there). Resolves to DirectoryResult<startup | null>. */
export async function getStartupBySlug(supabase, slug) {
  if (typeof slug !== "string" || !SLUG_RE.test(slug)) return failure("invalid", { errors: ["slug is not valid."] });
  try {
    const { data, error } = await supabase
      .from(DIRECTORY_TABLES.startups)
      .select(`${STARTUP_COLUMNS}, links:${DIRECTORY_TABLES.links}(${LINK_EMBED_COLUMNS}, founder:${DIRECTORY_TABLES.founders}(${FOUNDER_COLUMNS}))`)
      .eq("slug", slug)
      .maybeSingle();
    if (error) return fromError(error);
    if (!data) return { ok: true, data: null };
    const { links, ...startup } = data;
    const founders = (Array.isArray(links) ? links : [])
      .map(flattenFounderLink)
      .filter(Boolean)
      .sort((a, b) => a.full_name.localeCompare(b.full_name));
    return { ok: true, data: { ...startup, founders } };
  } catch {
    return failure("error");
  }
}

/** A founder with every startup they are linked to. Resolves to DirectoryResult<founder | null>. */
export async function getFounderBySlug(supabase, slug) {
  if (typeof slug !== "string" || !SLUG_RE.test(slug)) return failure("invalid", { errors: ["slug is not valid."] });
  try {
    const { data, error } = await supabase
      .from(DIRECTORY_TABLES.founders)
      .select(`${FOUNDER_COLUMNS}, links:${DIRECTORY_TABLES.links}(${LINK_EMBED_COLUMNS}, startup:${DIRECTORY_TABLES.startups}(${STARTUP_COLUMNS}))`)
      .eq("slug", slug)
      .maybeSingle();
    if (error) return fromError(error);
    if (!data) return { ok: true, data: null };
    const { links, ...founder } = data;
    const startups = (Array.isArray(links) ? links : [])
      .map(flattenStartupLink)
      .filter(Boolean)
      .sort((a, b) => a.name.localeCompare(b.name));
    return { ok: true, data: { ...founder, startups } };
  } catch {
    return failure("error");
  }
}

/* ------------------------------------------------------------------ duplicate detection */

function sameCity(a, b) {
  return String(a ?? "").trim().toLowerCase() === String(b ?? "").trim().toLowerCase();
}

/**
 * Existing startups that look like `input` (a validated or raw startup), other than the record with the same slug.
 * Reasons: same_website_domain, same_name_and_city (both block an insert, the database enforces them too),
 * same_name (same name in another city: a person decides).
 */
export async function findStartupDuplicates(supabase, input) {
  try {
    const domain = websiteDomain(input?.website_url);
    const nameKey = normalizeNameKey(input?.name);
    const found = new Map();
    const queries = [];
    if (domain) queries.push(supabase.from(DIRECTORY_TABLES.startups).select(STARTUP_COLUMNS).eq("website_domain", domain));
    if (nameKey) queries.push(supabase.from(DIRECTORY_TABLES.startups).select(STARTUP_COLUMNS).eq("name_key", nameKey));
    for (const result of await Promise.all(queries)) {
      if (result.error) return fromError(result.error);
      for (const row of result.data ?? []) found.set(row.id, row);
    }
    const candidates = [];
    for (const row of found.values()) {
      if (input?.slug && row.slug === input.slug) continue;
      const reasons = [];
      if (domain && row.website_domain === domain) reasons.push("same_website_domain");
      if (nameKey && row.name_key === nameKey) reasons.push(sameCity(row.city, input?.city) ? "same_name_and_city" : "same_name");
      if (reasons.length) candidates.push({ record: row, reasons });
    }
    return { ok: true, data: candidates };
  } catch {
    return failure("error");
  }
}

/** Existing founders that look like `input`: same LinkedIn profile (blocks) or same name (a person decides). */
export async function findFounderDuplicates(supabase, input) {
  try {
    const liKey = linkedinKey(input?.linkedin_url);
    const nameKey = normalizeNameKey(input?.full_name);
    const found = new Map();
    const queries = [];
    if (liKey) queries.push(supabase.from(DIRECTORY_TABLES.founders).select(FOUNDER_COLUMNS).eq("linkedin_key", liKey));
    if (nameKey) queries.push(supabase.from(DIRECTORY_TABLES.founders).select(FOUNDER_COLUMNS).eq("name_key", nameKey));
    for (const result of await Promise.all(queries)) {
      if (result.error) return fromError(result.error);
      for (const row of result.data ?? []) found.set(row.id, row);
    }
    const candidates = [];
    for (const row of found.values()) {
      if (input?.slug && row.slug === input.slug) continue;
      const reasons = [];
      if (liKey && row.linkedin_key === liKey) reasons.push("same_linkedin_profile");
      if (nameKey && row.name_key === nameKey) reasons.push("same_name");
      if (reasons.length) candidates.push({ record: row, reasons });
    }
    return { ok: true, data: candidates };
  } catch {
    return failure("error");
  }
}

/* ------------------------------------------------------------------ safe merge (updates never blank or downgrade) */

function isEmptyValue(v) {
  return v === undefined || v === null || (Array.isArray(v) && v.length === 0);
}

function union(existing = [], incoming = []) {
  const out = [...existing];
  for (const item of incoming) if (!out.includes(item)) out.push(item);
  return out;
}

function mergeFieldSources(existing = {}, incoming = {}) {
  const out = { ...existing };
  for (const [field, urls] of Object.entries(incoming)) out[field] = union(out[field] ?? [], urls);
  return out;
}

function laterOf(a, b) {
  if (!a) return b ?? null;
  if (!b) return a;
  return Date.parse(a) >= Date.parse(b) ? a : b;
}

/**
 * Builds the smallest patch that applies `incoming` on top of `existing` without losing anything:
 * empty values are ignored, lists are unioned, last_verified_at only moves forward, and
 * "unverified" never overwrites "verified" or "needs_review".
 * Returns { patch, merged } where `merged` is the record as it would look afterwards.
 */
export function buildSafePatch(existing, incoming, { scalarFields, listFields = [], hasFieldSources = true }) {
  const patch = {};
  for (const key of scalarFields) {
    const v = incoming[key];
    if (!isEmptyValue(v) && v !== existing[key]) patch[key] = v;
  }
  for (const key of listFields) {
    if (isEmptyValue(incoming[key])) continue;
    const merged = union(existing[key] ?? [], incoming[key]);
    if (merged.length !== (existing[key] ?? []).length) patch[key] = merged;
  }
  if (hasFieldSources && !isEmptyValue(incoming.field_sources) && Object.keys(incoming.field_sources).length) {
    const merged = mergeFieldSources(existing.field_sources ?? {}, incoming.field_sources);
    if (JSON.stringify(merged) !== JSON.stringify(existing.field_sources ?? {})) patch.field_sources = merged;
  }
  // The verification date only ever moves forward.
  const verifiedAt = laterOf(existing.last_verified_at, incoming.last_verified_at);
  if (verifiedAt && (!existing.last_verified_at || Date.parse(verifiedAt) > Date.parse(existing.last_verified_at))) {
    patch.last_verified_at = verifiedAt;
  }
  const status = incoming.verification_status;
  if (status && status !== existing.verification_status && !(status === "unverified" && existing.verification_status !== "unverified")) {
    patch.verification_status = status;
  }
  return { patch, merged: { ...existing, ...patch } };
}

const STARTUP_SCALARS = ["name", "description", "website_url", "linkedin_url", "industry", "sub_industry", "city", "state", "founded_year", "stage", "notes"];
const FOUNDER_SCALARS = ["full_name", "bio", "linkedin_url", "city", "state", "country"];
const LINK_SCALARS = ["role"];

/* ------------------------------------------------------------------ writes (service-role client only) */

/**
 * Creates or safely updates one startup, keyed by slug. Never creates a likely duplicate.
 * Resolves to DirectoryResult<{ action: "inserted" | "updated" | "unchanged", record }>.
 * `allowSameName` lets a person confirm that the same name in another city is a different company.
 */
export async function upsertStartup(supabase, input, { allowSameName = false, now = Date.now() } = {}) {
  const checked = validateStartupInput(input, { partial: true, now });
  if (!checked.ok) return failure("invalid", { errors: checked.errors });
  const value = checked.value;
  try {
    const { data: existing, error } = await supabase.from(DIRECTORY_TABLES.startups).select(STARTUP_COLUMNS).eq("slug", value.slug).maybeSingle();
    if (error) return fromError(error);

    if (!existing) {
      const evidence = verifiedEvidenceProblem(value);
      if (evidence) return failure("invalid", { errors: [evidence] });
      const dupes = await findStartupDuplicates(supabase, value);
      if (!dupes.ok) return dupes;
      const blocking = dupes.data.filter((d) => !d.reasons.every((r) => r === "same_name") || !allowSameName);
      if (blocking.length) return failure("duplicate", { candidates: blocking });
      const { data, error: insertError } = await supabase.from(DIRECTORY_TABLES.startups).insert(value).select(STARTUP_COLUMNS).single();
      if (insertError) return fromError(insertError);
      return { ok: true, data: { action: "inserted", record: data } };
    }

    const { patch, merged } = buildSafePatch(existing, value, {
      scalarFields: STARTUP_SCALARS,
      listFields: ["other_profile_urls", "source_urls"],
    });
    if (Object.keys(patch).length === 0) return { ok: true, data: { action: "unchanged", record: existing } };
    const evidence = verifiedEvidenceProblem(merged);
    if (evidence) return failure("invalid", { errors: [evidence] });
    // A changed website, name or city could now collide with another startup: check before the database does.
    if (patch.website_url || patch.name || patch.city) {
      const dupes = await findStartupDuplicates(supabase, { ...merged, slug: existing.slug });
      if (!dupes.ok) return dupes;
      const blocking = dupes.data.filter((d) => !d.reasons.every((r) => r === "same_name") || !allowSameName);
      if (blocking.length) return failure("duplicate", { candidates: blocking });
    }
    const { data, error: updateError } = await supabase.from(DIRECTORY_TABLES.startups).update(patch).eq("id", existing.id).select(STARTUP_COLUMNS).single();
    if (updateError) return fromError(updateError);
    return { ok: true, data: { action: "updated", record: data } };
  } catch {
    return failure("error");
  }
}

/** Creates or safely updates one founder, keyed by slug. Same rules as upsertStartup. */
export async function upsertFounder(supabase, input, { allowSameName = false, now = Date.now() } = {}) {
  const checked = validateFounderInput(input, { partial: true, now });
  if (!checked.ok) return failure("invalid", { errors: checked.errors });
  const value = checked.value;
  try {
    const { data: existing, error } = await supabase.from(DIRECTORY_TABLES.founders).select(FOUNDER_COLUMNS).eq("slug", value.slug).maybeSingle();
    if (error) return fromError(error);

    const blockers = (dupes) => dupes.filter((d) => d.reasons.includes("same_linkedin_profile") || !allowSameName);

    if (!existing) {
      const evidence = verifiedEvidenceProblem(value);
      if (evidence) return failure("invalid", { errors: [evidence] });
      const dupes = await findFounderDuplicates(supabase, value);
      if (!dupes.ok) return dupes;
      const blocking = blockers(dupes.data);
      if (blocking.length) return failure("duplicate", { candidates: blocking });
      const { data, error: insertError } = await supabase.from(DIRECTORY_TABLES.founders).insert(value).select(FOUNDER_COLUMNS).single();
      if (insertError) return fromError(insertError);
      return { ok: true, data: { action: "inserted", record: data } };
    }

    const { patch, merged } = buildSafePatch(existing, value, {
      scalarFields: FOUNDER_SCALARS,
      listFields: ["other_profile_urls", "source_urls"],
    });
    if (Object.keys(patch).length === 0) return { ok: true, data: { action: "unchanged", record: existing } };
    const evidence = verifiedEvidenceProblem(merged);
    if (evidence) return failure("invalid", { errors: [evidence] });
    if (patch.linkedin_url) {
      const dupes = await findFounderDuplicates(supabase, { ...merged, slug: existing.slug });
      if (!dupes.ok) return dupes;
      const blocking = dupes.data.filter((d) => d.reasons.includes("same_linkedin_profile"));
      if (blocking.length) return failure("duplicate", { candidates: blocking });
    }
    const { data, error: updateError } = await supabase.from(DIRECTORY_TABLES.founders).update(patch).eq("id", existing.id).select(FOUNDER_COLUMNS).single();
    if (updateError) return fromError(updateError);
    return { ok: true, data: { action: "updated", record: data } };
  } catch {
    return failure("error");
  }
}

/**
 * Links a founder to a startup (both by slug) with the role they hold there. A founder may be linked to
 * several startups, a startup to several founders; the same pair is only ever stored once.
 */
export async function linkFounderToStartup(supabase, input, { now = Date.now() } = {}) {
  const checked = validateLinkInput(input, { partial: true, now });
  if (!checked.ok) return failure("invalid", { errors: checked.errors });
  const value = checked.value;
  try {
    const [startup, founder] = await Promise.all([
      supabase.from(DIRECTORY_TABLES.startups).select("id").eq("slug", value.startup_slug).maybeSingle(),
      supabase.from(DIRECTORY_TABLES.founders).select("id").eq("slug", value.founder_slug).maybeSingle(),
    ]);
    if (startup.error) return fromError(startup.error);
    if (founder.error) return fromError(founder.error);
    if (!startup.data) return failure("invalid", { errors: [`No startup with slug "${value.startup_slug}".`] });
    if (!founder.data) return failure("invalid", { errors: [`No founder with slug "${value.founder_slug}".`] });

    const ids = { startup_id: startup.data.id, founder_id: founder.data.id };
    const { data: existing, error } = await supabase
      .from(DIRECTORY_TABLES.links)
      .select(LINK_COLUMNS)
      .eq("startup_id", ids.startup_id)
      .eq("founder_id", ids.founder_id)
      .maybeSingle();
    if (error) return fromError(error);

    const { startup_slug, founder_slug, ...fields } = value;
    void startup_slug;
    void founder_slug;

    if (!existing) {
      const evidence = verifiedEvidenceProblem(fields);
      if (evidence) return failure("invalid", { errors: [evidence] });
      const { data, error: insertError } = await supabase.from(DIRECTORY_TABLES.links).insert({ ...ids, ...fields }).select(LINK_COLUMNS).single();
      if (insertError) return fromError(insertError);
      return { ok: true, data: { action: "inserted", record: data } };
    }

    const { patch, merged } = buildSafePatch(existing, fields, {
      scalarFields: LINK_SCALARS,
      listFields: ["source_urls"],
      hasFieldSources: false,
    });
    if (Object.keys(patch).length === 0) return { ok: true, data: { action: "unchanged", record: existing } };
    const evidence = verifiedEvidenceProblem(merged);
    if (evidence) return failure("invalid", { errors: [evidence] });
    const { data, error: updateError } = await supabase
      .from(DIRECTORY_TABLES.links)
      .update(patch)
      .eq("startup_id", ids.startup_id)
      .eq("founder_id", ids.founder_id)
      .select(LINK_COLUMNS)
      .single();
    if (updateError) return fromError(updateError);
    return { ok: true, data: { action: "updated", record: data } };
  } catch {
    return failure("error");
  }
}
