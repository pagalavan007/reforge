/**
 * URL state for /discover (Set 7B). Pure JavaScript so it can be unit-tested with Node's runner, like the
 * dashboard and directory helpers.
 *
 * The page is driven entirely by the query string (?q=&industry=&state=&city=&stage=&sort=&page=), which keeps
 * results shareable and lets the back button and the "back to search results" link restore the exact view.
 * Everything that comes out of the URL is untrusted: it is trimmed, length-capped, stripped of control
 * characters, and an unknown stage or a malformed page number falls back to "no filter" / page 1.
 */
import { COMPANY_STAGES } from "../../lib/directory/directory-core.mjs";

export const DISCOVER_PATH = "/discover";
export const DISCOVER_PAGE_SIZE = 12;

const MAX_PAGE = 10_000;
const SORTS = ["relevance"];
const MAX_QUERY_LENGTH = 100;
const MAX_FILTER_LENGTH = 80;

function firstValue(value) {
  return Array.isArray(value) ? value[0] : value;
}

function stripControlCharacters(text) {
  let out = "";
  for (const ch of text) {
    const code = ch.charCodeAt(0);
    out += code < 32 || code === 127 ? " " : ch;
  }
  return out;
}

function cleanText(value, max) {
  const v = firstValue(value);
  if (typeof v !== "string") return "";
  return stripControlCharacters(v).replace(/\s+/g, " ").trim().slice(0, max);
}

/** Reads untrusted search params (a plain object from Next.js or a URLSearchParams) into a safe, complete object. */
export function parseDiscoverParams(raw) {
  let source = {};
  if (raw instanceof URLSearchParams) source = Object.fromEntries(raw.entries());
  else if (raw && typeof raw === "object") source = raw;

  const stage = cleanText(source.stage, 40);
  const sort = cleanText(source.sort, 20);
  const mode = cleanText(source.mode, 20);
  const pageText = cleanText(source.page, 6);
  const page = /^\d+$/.test(pageText) ? Math.min(Math.max(Number.parseInt(pageText, 10), 1), MAX_PAGE) : 1;

  return {
    q: cleanText(source.q, MAX_QUERY_LENGTH),
    industry: cleanText(source.industry, MAX_FILTER_LENGTH),
    state: cleanText(source.state, MAX_FILTER_LENGTH),
    city: cleanText(source.city, MAX_FILTER_LENGTH),
    stage: COMPANY_STAGES.includes(stage) ? stage : "",
    sort: SORTS.includes(sort) ? sort : "",
    mode: mode === "browse" ? "browse" : "recommendations",
    page,
  };
}

/** True when a search term or any filter is set. Sort and page do not count: they change order, not membership. */
export function hasActiveFilters(params) {
  return Boolean(params.q || params.industry || params.state || params.city || params.stage);
}

/** "?q=razor&page=2": blank values and page 1 are left out, so the default view is just "/discover". */
export function discoverQueryString(params, overrides = {}) {
  const merged = { ...params, ...overrides };
  const search = new URLSearchParams();
  for (const key of ["q", "industry", "state", "city", "stage", "sort"]) {
    if (merged[key]) search.set(key, merged[key]);
  }
  if (merged.mode === "browse") search.set("mode", "browse");
  if (merged.page > 1) search.set("page", String(merged.page));
  const text = search.toString();
  return text ? `?${text}` : "";
}

export function discoverHref(params, overrides = {}) {
  return `${DISCOVER_PATH}${discoverQueryString(params, overrides)}`;
}

/** Link to one founder's profile that remembers the search, so "Back to search results" restores it. */
export function founderHref(slug, params) {
  return `${DISCOVER_PATH}/${encodeURIComponent(slug)}${discoverQueryString(params)}`;
}

/** The filters object the directory read helper expects, including the page window. */
export function toCardFilters(params) {
  return {
    search: params.q || undefined,
    industry: params.industry || undefined,
    state: params.state || undefined,
    city: params.city || undefined,
    stage: params.stage || undefined,
    limit: DISCOVER_PAGE_SIZE,
    offset: (params.page - 1) * DISCOVER_PAGE_SIZE,
  };
}

/** Which cards are on this page: { from, to, totalPages }. `total` may be null when the server did not report it. */
export function pageWindow(page, total, size = DISCOVER_PAGE_SIZE) {
  if (typeof total !== "number" || total <= 0) return { from: 0, to: 0, totalPages: total === 0 ? 0 : null };
  return {
    from: (page - 1) * size + 1,
    to: Math.min(total, page * size),
    totalPages: Math.ceil(total / size),
  };
}
