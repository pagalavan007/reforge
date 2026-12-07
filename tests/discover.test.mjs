import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  buildPrefixTsQuery,
  listDiscoveryFilterOptions,
  listFounderCards,
  shapeFilterOptions,
} from "../src/lib/directory/directory-core.mjs";
import {
  countVerified,
  fieldLabel,
  formatVerifiedDate,
  joinPlace,
  safeHttpUrl,
  uniqueSafeUrls,
  urlLabel,
  verificationInfo,
} from "../src/components/founders/discover-format.mjs";
import {
  DISCOVER_PAGE_SIZE,
  discoverHref,
  discoverQueryString,
  founderHref,
  hasActiveFilters,
  pageWindow,
  parseDiscoverParams,
  toCardFilters,
} from "../src/components/founders/discover-params.mjs";

/* ----------------------------------------------------------------------------- fake view client */

/**
 * A small stand-in for the Supabase client that serves the directory_founder_cards view from memory.
 * It supports the builder methods listFounderCards uses (select, textSearch, ilike, eq, in, order, range)
 * and an rpc() for the filter options. It cannot prove Postgres full-text behaviour or RLS; those are
 * covered by supabase/tests/discovery_verify.sql against a real database.
 */
function fakeViewClient(rows, { failOn, rpcRows, rpcError } = {}) {
  const calls = [];
  const searchableFields = ["full_name", "startup_name", "role", "industry", "sub_industry", "startup_city", "startup_state", "startup_description"];
  const words = (row) =>
    searchableFields.map((key) => row[key])
      .filter((v) => typeof v === "string")
      .join(" ")
      .toLowerCase()
      .match(/[\p{L}\p{N}]+/gu) ?? [];

  return {
    calls,
    from(view) {
      const call = { view, select: null, filters: [], text: null, orders: [], range: null };
      calls.push(call);
      const b = {
        select(columns, options) { call.select = { columns, options }; return b; },
        textSearch(col, q, o) { call.text = { col, q, o }; return b; },
        ilike(col, val) { call.filters.push(["ilike", col, val]); return b; },
        eq(col, val) { call.filters.push(["eq", col, val]); return b; },
        in(col, vals) { call.filters.push(["in", col, vals]); return b; },
        order(col, o) { call.orders.push([col, o?.ascending !== false]); return b; },
        range(from, to) { call.range = [from, to]; return b; },
        then(resolve, reject) {
          const run = () => {
            const err = failOn?.(call);
            if (err) return { data: null, error: err, count: null };
            let out = rows.filter((row) => {
              if (call.text) {
                const terms = call.text.q.split(" & ").map((t) => t.replace(/:\*$/, ""));
                const hay = words(row);
                if (!terms.every((t) => hay.some((w) => w.startsWith(t)))) return false;
              }
              return call.filters.every(([kind, col, val]) => {
                if (kind === "eq") return row[col] === val;
                if (kind === "in") return val.includes(row[col]);
                return String(row[col] ?? "").toLowerCase() === String(val).replace(/\\([\\%_])/g, "$1").toLowerCase();
              });
            });
            const count = out.length;
            for (const [col, asc] of [...call.orders].reverse()) {
              out = [...out].sort((x, y) => String(x[col] ?? "").localeCompare(String(y[col] ?? "")) * (asc ? 1 : -1));
            }
            if (call.range) out = out.slice(call.range[0], call.range[1] + 1);
            return { data: out, error: null, count };
          };
          return Promise.resolve(run()).then(resolve, reject);
        },
      };
      return b;
    },
    async rpc(name) {
      calls.push({ rpc: name });
      return rpcError ? { data: null, error: rpcError } : { data: rpcRows ?? [], error: null };
    },
  };
}

const SRC = "https://example.com/about";

function card(over = {}) {
  return {
    startup_id: "s-razorpay",
    founder_id: "f-harshil",
    role: "Co-founder & CEO",
    link_source_urls: [SRC],
    link_verification_status: "verified",
    link_last_verified_at: "2026-12-07T00:00:00Z",
    founder_slug: "harshil-mathur",
    full_name: "Harshil Mathur",
    founder_linkedin_url: null,
    founder_other_profile_urls: [],
    founder_city: null,
    founder_state: null,
    founder_country: "India",
    founder_source_urls: [SRC],
    founder_verification_status: "verified",
    founder_last_verified_at: "2026-12-07T00:00:00Z",
    startup_slug: "razorpay",
    startup_name: "Razorpay",
    startup_description: "Payments company.",
    startup_website_url: "https://razorpay.com",
    startup_linkedin_url: null,
    industry: "Fintech",
    sub_industry: "Payments",
    startup_city: "Bengaluru",
    startup_state: "Karnataka",
    founded_year: null,
    stage: null,
    startup_source_urls: [SRC],
    startup_verification_status: "verified",
    startup_last_verified_at: "2026-12-07T00:00:00Z",
    ...over,
  };
}

const ROWS = [
  card(),
  card({ founder_id: "f-shashank", founder_slug: "shashank-kumar", full_name: "Shashank Kumar", role: "Co-founder & CTO" }),
  card({
    startup_id: "s-zerodha", founder_id: "f-nithin", founder_slug: "nithin-kamath", full_name: "Nithin Kamath",
    role: "Founder, CEO", startup_slug: "zerodha", startup_name: "Zerodha", startup_description: "Stockbroking platform.",
    sub_industry: "Stockbroking", stage: "Bootstrapped",
  }),
  card({
    startup_id: "s-zerodha", founder_id: "f-nikhil", founder_slug: "nikhil-kamath", full_name: "Nikhil Kamath",
    role: "Co-founder & CFO", startup_slug: "zerodha", startup_name: "Zerodha", startup_description: "Stockbroking platform.",
    sub_industry: "Stockbroking", stage: "Bootstrapped",
  }),
  // Founder linked to a SECOND startup in another city and industry, with every optional field missing.
  card({
    startup_id: "s-meesho", founder_id: "f-nikhil", founder_slug: "nikhil-kamath", full_name: "Nikhil Kamath",
    role: null, startup_slug: "meesho", startup_name: "Meesho", startup_description: null, startup_website_url: null,
    industry: "E-commerce", sub_industry: null, startup_city: "Bengaluru", startup_state: "Karnataka",
    link_source_urls: [], link_verification_status: "unverified", link_last_verified_at: null,
  }),
  card({
    startup_id: "s-pune", founder_id: "f-asha", founder_slug: "asha-rao", full_name: "Asha Rao", role: "CEO",
    startup_slug: "acme", startup_name: "Acme Robotics", startup_description: "Warehouse robots.",
    industry: "Robotics", sub_industry: null, startup_city: "Pune", startup_state: "Maharashtra", stage: "Seed",
    founder_verification_status: "unverified", founder_last_verified_at: null, founder_source_urls: [],
  }),
];

const ok = (result) => {
  assert.equal(result.ok, true, JSON.stringify(result));
  return result.data;
};
const names = (data) => data.items.map((i) => `${i.full_name}@${i.startup_name}`);

/* ----------------------------------------------------------------------------- search term building */

test("buildPrefixTsQuery keeps letters and digits and matches word prefixes", () => {
  assert.equal(buildPrefixTsQuery("razor"), "razor:*");
  assert.equal(buildPrefixTsQuery("  Zero  Dha "), "zero:* & dha:*");
  assert.equal(buildPrefixTsQuery("a & b | !c <-> d:*"), "a:* & b:* & c:* & d:*");
  assert.equal(buildPrefixTsQuery("it's (payments)"), "it:* & s:* & payments:*");
});

test("buildPrefixTsQuery cannot be used to inject tsquery syntax and returns null when nothing is searchable", () => {
  assert.equal(buildPrefixTsQuery("!!!"), null);
  assert.equal(buildPrefixTsQuery("   "), null);
  assert.equal(buildPrefixTsQuery(null), null);
  assert.equal(buildPrefixTsQuery(42), null);
  const q = buildPrefixTsQuery("x'); drop table directory_startups; --");
  assert.ok(/^[\p{L}\p{N}:* &]+$/u.test(q), q);
  assert.equal(buildPrefixTsQuery("a a A"), "a:*", "duplicate words collapse");
  assert.equal(buildPrefixTsQuery(Array.from({ length: 20 }, (_, i) => `w${i}`).join(" ")).split(" & ").length, 8, "at most 8 terms");
  assert.equal(buildPrefixTsQuery(Array.from({ length: 32 }, (_, i) => `profile${i}`), "or", 32).split(" | ").length, 32, "profile ranking can search all 32 profile terms");
  assert.equal(buildPrefixTsQuery("x".repeat(200)).length, 40 + 2, "each term is capped at 40 characters");
});

/* ----------------------------------------------------------------------------- listFounderCards: search + filters */

test("with no search or filters every founder-at-startup card is listed, alphabetically", async () => {
  const data = ok(await listFounderCards(fakeViewClient(ROWS)));
  assert.equal(data.total, 6);
  assert.deepEqual(names(data), [
    "Asha Rao@Acme Robotics",
    "Harshil Mathur@Razorpay",
    "Nikhil Kamath@Meesho",
    "Nikhil Kamath@Zerodha",
    "Nithin Kamath@Zerodha",
    "Shashank Kumar@Razorpay",
  ]);
});

test("search matches founder name, startup name and keywords, including word prefixes", async () => {
  const client = fakeViewClient(ROWS);
  assert.deepEqual(names(ok(await listFounderCards(client, { search: "harshil" }))), ["Harshil Mathur@Razorpay"]);
  assert.deepEqual(names(ok(await listFounderCards(client, { search: "razor" }))).sort(), ["Harshil Mathur@Razorpay", "Shashank Kumar@Razorpay"]);
  assert.deepEqual(names(ok(await listFounderCards(client, { search: "stockbroking" }))).sort(), ["Nikhil Kamath@Zerodha", "Nithin Kamath@Zerodha"]);
  assert.deepEqual(names(ok(await listFounderCards(client, { search: "robots" }))), ["Asha Rao@Acme Robotics"]);
  assert.equal(client.calls[0].text.col, "search_vector");
  assert.equal(client.calls[0].text.q, "harshil:*");
  assert.equal(client.calls[0].text.o.config, "simple");
});

test("search words are AND-ed and combine with every filter", async () => {
  const client = fakeViewClient(ROWS);
  assert.deepEqual(names(ok(await listFounderCards(client, { search: "nikhil zerodha" }))), ["Nikhil Kamath@Zerodha"]);
  assert.equal(ok(await listFounderCards(client, { search: "nikhil", industry: "Fintech" })).total, 1);
  assert.deepEqual(
    names(ok(await listFounderCards(client, { search: "nikhil", industry: "E-commerce" }))),
    ["Nikhil Kamath@Meesho"],
  );
  assert.equal(ok(await listFounderCards(client, { search: "nikhil", industry: "Robotics" })).total, 0, "search AND filter, never OR");
});

test("industry, state, city and stage filters are applied to the startup and combine with AND", async () => {
  const client = fakeViewClient(ROWS);
  assert.equal(ok(await listFounderCards(client, { industry: "fintech" })).total, 4, "case-insensitive");
  assert.deepEqual(names(ok(await listFounderCards(client, { state: "Maharashtra" }))), ["Asha Rao@Acme Robotics"]);
  assert.deepEqual(names(ok(await listFounderCards(client, { city: "Pune" }))), ["Asha Rao@Acme Robotics"]);
  assert.equal(ok(await listFounderCards(client, { city: "Bengaluru" })).total, 5);
  assert.equal(ok(await listFounderCards(client, { stage: "Bootstrapped" })).total, 2);
  assert.equal(ok(await listFounderCards(client, { city: "Bengaluru", stage: "Bootstrapped", industry: "Fintech" })).total, 2);
  assert.equal(ok(await listFounderCards(client, { city: "Pune", stage: "Bootstrapped" })).total, 0);
  const startupColumns = client.calls.flatMap((c) => c.filters.map((f) => f[1]));
  assert.ok(startupColumns.includes("startup_state") && startupColumns.includes("startup_city"), "state and city filter the startup, not the founder");
});

test("an unknown stage is ignored instead of being sent to the database", async () => {
  const client = fakeViewClient(ROWS);
  const data = ok(await listFounderCards(client, { stage: "Series Z" }));
  assert.equal(data.total, 6);
  assert.ok(!client.calls[0].filters.some((f) => f[1] === "stage"));
});

test("LIKE wildcards typed into a filter are matched literally", async () => {
  const client = fakeViewClient(ROWS);
  assert.equal(ok(await listFounderCards(client, { city: "%" })).total, 0);
  assert.equal(client.calls[0].filters[0][2], "\\%");
});

/* ----------------------------------------------------------------------------- listFounderCards: empty, odd input, errors */

test("no match is a successful, empty result (not an error)", async () => {
  const data = ok(await listFounderCards(fakeViewClient(ROWS), { search: "nonexistentcompany" }));
  assert.deepEqual(data, { items: [], total: 0, teammates: {}, teammatesLoaded: true });
});

test("a search with nothing searchable returns an empty result without querying the database", async () => {
  const client = fakeViewClient(ROWS);
  const data = ok(await listFounderCards(client, { search: "!!!" }));
  assert.equal(data.total, 0);
  assert.equal(client.calls.length, 0);
});

test("an empty directory returns an empty result", async () => {
  const data = ok(await listFounderCards(fakeViewClient([])));
  assert.deepEqual([data.items.length, data.total], [0, 0]);
});

test("database failures are classified, never thrown", async () => {
  const session = await listFounderCards(fakeViewClient(ROWS, { failOn: () => ({ code: "42501", message: "permission denied" }) }));
  assert.deepEqual([session.ok, session.reason], [false, "session"]);
  const missing = await listFounderCards(fakeViewClient(ROWS, { failOn: () => ({ code: "42P01", message: 'relation "directory_founder_cards" does not exist' }) }));
  assert.deepEqual([missing.ok, missing.reason], [false, "unavailable"]);
  const other = await listFounderCards(fakeViewClient(ROWS, { failOn: () => ({ message: "boom" }) }));
  assert.deepEqual([other.ok, other.reason], [false, "error"]);
  const thrown = await listFounderCards({ from() { throw new Error("network down"); } });
  assert.deepEqual([thrown.ok, thrown.reason], [false, "error"]);
  assert.ok(!JSON.stringify(thrown).includes("network down"), "raw errors are not exposed");
});

/* ----------------------------------------------------------------------------- pagination */

test("pagination slices a stable ordering and reports the full total", async () => {
  const many = Array.from({ length: 30 }, (_, i) =>
    card({ startup_id: `s${i}`, founder_id: `f${i}`, founder_slug: `person-${String(i).padStart(2, "0")}`, full_name: `Person ${String(i).padStart(2, "0")}`, startup_name: `Co ${i}` }),
  );
  const client = fakeViewClient(many);
  const first = ok(await listFounderCards(client, { limit: 12, offset: 0 }));
  const second = ok(await listFounderCards(client, { limit: 12, offset: 12 }));
  const third = ok(await listFounderCards(client, { limit: 12, offset: 24 }));
  assert.deepEqual([first.items.length, second.items.length, third.items.length], [12, 12, 6]);
  assert.equal(first.total, 30);
  const all = [...first.items, ...second.items, ...third.items].map((i) => i.founder_id);
  assert.equal(new Set(all).size, 30, "no card repeats or is skipped across pages");
  // Each search makes one page query (it has a range) plus one teammates query (it does not).
  const pageCalls = client.calls.filter((c) => c.range);
  assert.deepEqual(pageCalls.map((c) => c.range), [[0, 11], [12, 23], [24, 35]]);
  const orderColumns = pageCalls[0].orders.map((o) => o[0]);
  assert.deepEqual(orderColumns, ["full_name", "startup_name", "founder_id", "startup_id"], "ties are broken by ids so pages never overlap");
});

test("limit and offset are clamped to safe values", async () => {
  const client = fakeViewClient(ROWS);
  await listFounderCards(client, { limit: 100000, offset: -5 });
  await listFounderCards(client, { limit: 0, offset: "abc" });
  const pageCalls = client.calls.filter((c) => c.range);
  assert.deepEqual(pageCalls[0].range, [0, 99], "limit is capped at 100 and a negative offset becomes 0");
  assert.deepEqual(pageCalls[1].range, [0, 0], "a limit below 1 becomes 1 and a non-numeric offset becomes 0");
});

/* ----------------------------------------------------------------------------- founder / startup relationships */

test("every card names the other founders of its startup (several founders per startup)", async () => {
  const data = ok(await listFounderCards(fakeViewClient(ROWS), { search: "razorpay" }));
  assert.equal(data.teammatesLoaded, true);
  const razorpay = data.teammates["s-razorpay"].map((m) => m.full_name).sort();
  assert.deepEqual(razorpay, ["Harshil Mathur", "Shashank Kumar"]);
  assert.deepEqual(Object.keys(data.teammates), ["s-razorpay"], "only startups on this page are looked up");
});

test("a founder linked to two startups appears once per startup, each with its own role and teammates", async () => {
  const data = ok(await listFounderCards(fakeViewClient(ROWS), { search: "nikhil" }));
  assert.equal(data.items.length, 2);
  const [meesho, zerodha] = data.items;
  assert.equal(meesho.startup_name, "Meesho");
  assert.equal(meesho.role, null, "a missing role stays missing");
  assert.equal(zerodha.startup_name, "Zerodha");
  assert.equal(zerodha.role, "Co-founder & CFO");
  assert.equal(data.items[0].founder_id, data.items[1].founder_id);
  assert.deepEqual(data.teammates["s-zerodha"].map((m) => m.full_name).sort(), ["Nikhil Kamath", "Nithin Kamath"]);
  assert.deepEqual(data.teammates["s-meesho"].map((m) => m.full_name), ["Nikhil Kamath"]);
});

test("the teammates lookup is one bounded query for the startups on the page", async () => {
  const client = fakeViewClient(ROWS);
  await listFounderCards(client, { limit: 12 });
  const lookups = client.calls.filter((c) => c.filters.some((f) => f[0] === "in"));
  assert.equal(lookups.length, 1);
  assert.equal(client.calls.length, 2, "one page query plus one teammates query, nothing per card");
  assert.equal(lookups[0].select.columns, "startup_id, founder_slug, full_name, role");
});

test("a failed teammates lookup still returns the cards and says so", async () => {
  const client = fakeViewClient(ROWS, { failOn: (c) => (c.filters.some((f) => f[0] === "in") ? { message: "boom" } : null) });
  const data = ok(await listFounderCards(client));
  assert.equal(data.items.length, 6);
  assert.equal(data.teammatesLoaded, false);
  assert.deepEqual(data.teammates, {});
});

/* ----------------------------------------------------------------------------- missing optional fields and privacy */

test("missing optional fields come through as null, never as invented values", async () => {
  const data = ok(await listFounderCards(fakeViewClient(ROWS), { search: "meesho" }));
  const meesho = data.items[0];
  for (const key of ["role", "startup_description", "startup_website_url", "founder_linkedin_url", "sub_industry", "founded_year", "stage"]) {
    assert.equal(meesho[key], null, key);
  }
  assert.deepEqual(meesho.link_source_urls, []);
});

test("only an explicit column list is requested: no search_vector, and no contact columns exist", async () => {
  const client = fakeViewClient(ROWS);
  await listFounderCards(client);
  const columns = client.calls[0].select.columns;
  assert.ok(!columns.includes("search_vector"));
  assert.ok(!columns.includes("*"));
  assert.ok(!/email|phone|mobile|contact/i.test(columns), "no contact column is selected");
  assert.equal(client.calls[0].view, "directory_founder_cards");
  assert.deepEqual(client.calls[0].select.options, { count: "exact" });
});

/* ----------------------------------------------------------------------------- filter options */

test("shapeFilterOptions dedupes, sorts, drops blanks and keeps stages in their natural order", () => {
  const options = shapeFilterOptions([
    { kind: "industry", value: "Fintech" },
    { kind: "industry", value: "E-commerce" },
    { kind: "industry", value: "Fintech" },
    { kind: "city", value: "Pune" },
    { kind: "city", value: "Bengaluru" },
    { kind: "state", value: "Karnataka" },
    { kind: "stage", value: "Seed" },
    { kind: "stage", value: "Bootstrapped" },
    { kind: "stage", value: "Pre-seed" },
    { kind: "stage", value: "Series Z" },
    { kind: "city", value: "   " },
    { kind: "unknown", value: "x" },
    { kind: "state", value: null },
    null,
  ]);
  assert.deepEqual(options, {
    industries: ["E-commerce", "Fintech"],
    states: ["Karnataka"],
    cities: ["Bengaluru", "Pune"],
    stages: ["Pre-seed", "Seed", "Bootstrapped"],
  });
  assert.deepEqual(shapeFilterOptions(null), { industries: [], states: [], cities: [], stages: [] });
});

test("listDiscoveryFilterOptions calls the read-only function and classifies failures", async () => {
  const client = fakeViewClient([], { rpcRows: [{ kind: "industry", value: "Fintech" }] });
  assert.deepEqual(ok(await listDiscoveryFilterOptions(client)).industries, ["Fintech"]);
  assert.deepEqual(client.calls[0], { rpc: "directory_discovery_filter_options" });
  const failed = await listDiscoveryFilterOptions(fakeViewClient([], { rpcError: { code: "42883", message: "function does not exist" } }));
  assert.equal(failed.ok, false);
  const session = await listDiscoveryFilterOptions(fakeViewClient([], { rpcError: { code: "42501", message: "permission denied" } }));
  assert.equal(session.reason, "session");
});

/* ----------------------------------------------------------------------------- URL state */

test("parseDiscoverParams reads, cleans and bounds untrusted input", () => {
  assert.deepEqual(parseDiscoverParams({}), { q: "", industry: "", state: "", city: "", stage: "", sort: "", mode: "recommendations", page: 1 });
  assert.deepEqual(parseDiscoverParams(undefined), { q: "", industry: "", state: "", city: "", stage: "", sort: "", mode: "recommendations", page: 1 });
  assert.deepEqual(parseDiscoverParams(null), { q: "", industry: "", state: "", city: "", stage: "", sort: "", mode: "recommendations", page: 1 });
  const p = parseDiscoverParams({ q: "  razor \n\t pay  ", industry: "Fintech", state: "Karnataka", city: "Bengaluru", stage: "Seed", page: "3" });
  assert.deepEqual(p, { q: "razor pay", industry: "Fintech", state: "Karnataka", city: "Bengaluru", stage: "Seed", sort: "", mode: "recommendations", page: 3 });
  assert.equal(parseDiscoverParams({ q: ["first", "second"] }).q, "first", "repeated params use the first value");
  assert.equal(parseDiscoverParams({ q: "x".repeat(500) }).q.length, 100);
  assert.equal(parseDiscoverParams({ city: "y".repeat(500) }).city.length, 80);
  assert.equal(parseDiscoverParams({ q: "a\u0000b\u0007c" }).q, "a b c", "control characters become spaces");
  assert.equal(parseDiscoverParams(new URLSearchParams("q=zerodha&page=2")).q, "zerodha");
});

test("stage and page fall back safely", () => {
  assert.equal(parseDiscoverParams({ stage: "Series Z" }).stage, "");
  assert.equal(parseDiscoverParams({ stage: "seed" }).stage, "", "stage must match the stored spelling exactly");
  for (const bad of ["0", "-3", "abc", "1.5", "", "2e3", " "]) assert.equal(parseDiscoverParams({ page: bad }).page, 1, `page=${bad}`);
  assert.equal(parseDiscoverParams({ page: "99999999" }).page, 10000);
  assert.equal(parseDiscoverParams({ page: ["4", "5"] }).page, 4);
});

test("query strings and links leave out blanks and page 1, and round-trip", () => {
  const empty = parseDiscoverParams({});
  assert.equal(discoverQueryString(empty), "");
  assert.equal(discoverHref(empty), "/discover");
  const p = parseDiscoverParams({ q: "pay & co", industry: "Fintech", page: "2" });
  const href = discoverHref(p);
  assert.equal(href, "/discover?q=pay+%26+co&industry=Fintech&page=2");
  assert.deepEqual(parseDiscoverParams(new URLSearchParams(href.split("?")[1])), p);
  assert.equal(discoverHref(p, { page: 1 }), "/discover?q=pay+%26+co&industry=Fintech");
  assert.equal(discoverHref(p, { page: 3 }).endsWith("page=3"), true);
  assert.equal(founderHref("nithin-kamath", p), "/discover/nithin-kamath?q=pay+%26+co&industry=Fintech&page=2", "profile links remember the search");
  assert.equal(founderHref("a/b", empty), "/discover/a%2Fb", "the slug is encoded");
});

test("hasActiveFilters ignores the page number and sort", () => {
  assert.equal(hasActiveFilters(parseDiscoverParams({ page: "4" })), false);
  assert.equal(hasActiveFilters(parseDiscoverParams({ sort: "relevance" })), false);
  assert.equal(hasActiveFilters(parseDiscoverParams({ q: "x" })), true);
  assert.equal(hasActiveFilters(parseDiscoverParams({ stage: "Seed" })), true);
});

test("sort accepts relevance and drops anything else", () => {
  assert.equal(parseDiscoverParams({ sort: "relevance" }).sort, "relevance");
  assert.equal(parseDiscoverParams({ sort: "Relevance" }).sort, "");
  assert.equal(parseDiscoverParams({ sort: "score" }).sort, "");
  const href = discoverHref(parseDiscoverParams({ sort: "relevance", industry: "Fintech" }));
  assert.equal(href, "/discover?industry=Fintech&sort=relevance");
  assert.equal(parseDiscoverParams(new URLSearchParams(href.split("?")[1])).sort, "relevance");
  assert.equal(toCardFilters(parseDiscoverParams({ sort: "relevance", q: "pay" })).search, "pay");
});

test("directory mode is validated and preserved in browse links", () => {
  assert.equal(parseDiscoverParams({ mode: "unknown" }).mode, "recommendations");
  const browse = parseDiscoverParams({ mode: "browse", city: "Mumbai" });
  assert.equal(discoverHref(browse), "/discover?city=Mumbai&mode=browse");
  assert.equal(discoverHref(browse, { page: 2 }), "/discover?city=Mumbai&mode=browse&page=2");
  assert.equal(discoverHref(browse, { mode: "recommendations", city: "", page: 1 }), "/discover");
});

test("toCardFilters maps the URL to the read helper and turns the page into a window", () => {
  const f = toCardFilters(parseDiscoverParams({ q: "pay", state: "Karnataka", page: "3" }));
  assert.deepEqual(f, {
    search: "pay", industry: undefined, state: "Karnataka", city: undefined, stage: undefined,
    limit: DISCOVER_PAGE_SIZE, offset: 2 * DISCOVER_PAGE_SIZE,
  });
  assert.equal(toCardFilters(parseDiscoverParams({})).offset, 0);
});

test("pageWindow describes what is on screen", () => {
  assert.deepEqual(pageWindow(1, 30, 12), { from: 1, to: 12, totalPages: 3 });
  assert.deepEqual(pageWindow(3, 30, 12), { from: 25, to: 30, totalPages: 3 });
  assert.deepEqual(pageWindow(1, 0, 12), { from: 0, to: 0, totalPages: 0 });
  assert.deepEqual(pageWindow(1, null, 12), { from: 0, to: 0, totalPages: null });
  assert.deepEqual(pageWindow(1, 12, 12), { from: 1, to: 12, totalPages: 1 });
});

/* ----------------------------------------------------------------------------- display helpers */

test("safeHttpUrl only lets plain http(s) links through", () => {
  assert.equal(safeHttpUrl("https://razorpay.com/about/"), "https://razorpay.com/about/");
  assert.equal(safeHttpUrl("  http://example.com "), "http://example.com");
  for (const bad of ["javascript:alert(1)", "data:text/html,x", "mailto:a@b.co", "//evil.com", "/relative", "ftp://x.com", "https://user:pw@x.com", "not a url", "", "   ", null, undefined, 42, {}]) {
    assert.equal(safeHttpUrl(bad), null, String(bad));
  }
});

test("uniqueSafeUrls drops unsafe and repeated entries", () => {
  assert.deepEqual(uniqueSafeUrls(["https://a.com", "javascript:x", "https://a.com", "https://b.com"]), ["https://a.com", "https://b.com"]);
  assert.deepEqual(uniqueSafeUrls(null), []);
  assert.deepEqual(uniqueSafeUrls("https://a.com"), []);
});

test("labels are short and honest", () => {
  assert.equal(urlLabel("https://www.razorpay.com/about/"), "razorpay.com/about");
  assert.equal(urlLabel("javascript:alert(1)"), "");
  assert.ok(urlLabel(`https://example.com/${"x".repeat(200)}`).length <= 52);
  assert.equal(joinPlace("Bengaluru", "Karnataka"), "Bengaluru, Karnataka");
  assert.equal(joinPlace("Delhi", "delhi"), "Delhi", "repeated parts collapse");
  assert.equal(joinPlace(null, "  ", undefined), null);
  assert.equal(joinPlace(null, "Karnataka"), "Karnataka");
  assert.equal(fieldLabel("founded_year"), "Founded year");
  assert.equal(fieldLabel("linkedin_url"), "LinkedIn URL");
});

test("dates and verification labels", () => {
  assert.equal(formatVerifiedDate("2026-12-07T23:59:00Z"), "7 Dec 2026", "formatted in UTC so server and browser agree");
  assert.equal(formatVerifiedDate(null), null);
  assert.equal(formatVerifiedDate("not a date"), null);
  assert.deepEqual(verificationInfo("verified"), { label: "Verified", tone: "verified" });
  assert.deepEqual(verificationInfo("needs_review"), { label: "Needs review", tone: "review" });
  assert.deepEqual(verificationInfo("unverified"), { label: "Unverified", tone: "unverified" });
  for (const odd of ["VERIFIED", "true", "", null, undefined, 1]) assert.equal(verificationInfo(odd).tone, "unverified", `${odd} is never shown as verified`);
  assert.equal(countVerified(["verified", "unverified", "verified", null]), 2);
  assert.equal(countVerified(null), 0);
});

/* ----------------------------------------------------------------------------- the UI stays read-only and server-safe */

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const read = (rel) => readFileSync(join(ROOT, rel), "utf8");

test("the discovery files exist and the /discover page is no longer a placeholder", () => {
  for (const rel of [
    "src/app/(app)/discover/page.tsx",
    "src/app/(app)/discover/error.tsx",
    "src/app/(app)/discover/[slug]/page.tsx",
    "src/components/founders/discover.css",
    "supabase/migrations/20261207170000_directory_founder_discovery.sql",
  ]) assert.ok(existsSync(join(ROOT, rel)), rel);
  assert.ok(!/PlaceholderPage/.test(read("src/app/(app)/discover/page.tsx")));
});

test("discovery code reads through the signed-in client only", () => {
  const files = [
    "src/app/(app)/discover/page.tsx",
    "src/app/(app)/discover/[slug]/page.tsx",
    "src/components/founders/DiscoverResults.tsx",
    "src/components/founders/DiscoverFilters.tsx",
    "src/components/founders/FounderCard.tsx",
    "src/components/founders/MatchDetails.tsx",
    "src/lib/matching/founder-match.mjs",
    "src/lib/matching/founder-bios.mjs",
  ];
  for (const rel of files) {
    const text = read(rel);
    assert.ok(!/directory\/admin|SERVICE_ROLE|createAdmin/i.test(text), `${rel}: must not touch the admin helper or service-role key`);
    assert.ok(!/\.(insert|update|upsert|delete)\(/.test(text), `${rel}: discovery is read-only`);
    assert.ok(!/dangerouslySetInnerHTML/.test(text), `${rel}: no raw HTML`);
  }
});

test("both discovery pages re-check the session and noindex themselves", () => {
  for (const rel of ["src/app/(app)/discover/page.tsx", "src/app/(app)/discover/[slug]/page.tsx"]) {
    const text = read(rel);
    assert.ok(/getClaims\(\)/.test(text) && /redirect\(AUTH_ROUTES\.login\)/.test(text), `${rel}: session check`);
    assert.ok(/index:\s*false/.test(text), `${rel}: noindex`);
  }
});

test("Saved Founders streams its request-time database read behind a local Suspense boundary", () => {
  const text = read("src/app/(app)/saved-founders/page.tsx");
  assert.match(text, /import \{ connection \} from "next\/server"/);
  assert.match(text, /<Suspense fallback=/);
  assert.match(text, /<SavedFoundersContent\s*\/>/);
  assert.match(text, /await connection\(\);[\s\S]*?await listSavedFounders\(\)/);
});

test("the read model exposes no contact columns and no table is created", () => {
  const sql = read("supabase/migrations/20261207170000_directory_founder_discovery.sql").toLowerCase();
  assert.ok(!/\bemail\b|\bphone\b|\bmobile\b/.test(sql.replace(/--.*$/gm, "")), "no contact column in the view");
  assert.ok(!/create\s+table/.test(sql), "no new table");
  assert.ok(/security_invoker\s*=\s*true/.test(sql));
  assert.ok(/revoke all on table public\.directory_founder_cards from public, anon, authenticated/.test(sql));
});
