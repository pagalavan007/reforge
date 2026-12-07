import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  buildSafePatch,
  classifyDirectoryError,
  escapeLike,
  findFounderDuplicates,
  findStartupDuplicates,
  getFounderBySlug,
  getStartupBySlug,
  linkFounderToStartup,
  linkedinKey,
  listFounders,
  listStartups,
  normalizeNameKey,
  upsertFounder,
  upsertStartup,
  validateFounderInput,
  validateLinkInput,
  validateStartupInput,
  verifiedEvidenceProblem,
  websiteDomain,
} from "../src/lib/directory/directory-core.mjs";

/* ----------------------------------------------------------------------------- in-memory fake client */

/**
 * A small stand-in for the Supabase client. It stores rows per table, derives the same generated keys the
 * database derives, records every call, and supports the builder methods the helpers use.
 * It does NOT enforce unique indexes or CHECK constraints: those are covered by supabase/tests/directory_verify.sql.
 */
function fakeClient(seed = {}, { failOn } = {}) {
  const tables = {
    directory_startups: [...(seed.directory_startups ?? [])],
    directory_founders: [...(seed.directory_founders ?? [])],
    directory_startup_founders: [...(seed.directory_startup_founders ?? [])],
  };
  const calls = [];
  let nextId = 1;

  const derive = (table, row) => {
    const out = { ...row };
    if (table === "directory_startups") {
      out.name_key = normalizeNameKey(out.name);
      out.website_domain = websiteDomain(out.website_url);
      out.country = "India";
    }
    if (table === "directory_founders") {
      out.name_key = normalizeNameKey(out.full_name);
      out.linkedin_key = linkedinKey(out.linkedin_url);
    }
    return out;
  };

  return {
    calls,
    tables,
    from(table) {
      const call = { table, op: "select", select: null, filters: [], text: null, order: null, range: null, payload: null };
      calls.push(call);
      let single = null;
      const run = () => {
        if (failOn?.(call)) return { data: null, error: failOn(call), count: null };
        const rows = tables[table];
        const matches = rows.filter((r) => call.filters.every(([kind, col, val]) => {
          if (kind === "eq") return r[col] === val;
          if (kind === "ilike") return String(r[col] ?? "").toLowerCase() === String(val).replace(/\\([\\%_])/g, "$1").toLowerCase();
          return true;
        }));
        if (call.op === "insert") {
          const row = derive(table, { id: `id-${nextId++}`, ...call.payload });
          rows.push(row);
          return { data: single ? row : [row], error: null };
        }
        if (call.op === "update") {
          const updated = matches.map((r) => Object.assign(r, derive(table, { ...r, ...call.payload })));
          return { data: single ? (updated[0] ?? null) : updated, error: null };
        }
        if (single === "maybe") return { data: matches[0] ?? null, error: null };
        if (single === "one") return { data: matches[0] ?? null, error: matches[0] ? null : { code: "PGRST116", message: "no rows" } };
        return { data: matches, error: null, count: matches.length };
      };
      const b = {
        select(columns, options) { call.select = { columns, options }; return b; },
        insert(payload) { call.op = "insert"; call.payload = payload; return b; },
        update(payload) { call.op = "update"; call.payload = payload; return b; },
        eq(col, val) { call.filters.push(["eq", col, val]); return b; },
        ilike(col, val) { call.filters.push(["ilike", col, val]); return b; },
        textSearch(col, q, o) { call.text = { col, q, o }; return b; },
        order(col, o) { call.order = [col, o]; return b; },
        range(from, to) { call.range = [from, to]; return b; },
        maybeSingle() { single = "maybe"; return b; },
        single() { single = "one"; return b; },
        then(resolve, reject) { return Promise.resolve(run()).then(resolve, reject); },
      };
      return b;
    },
  };
}

const NOW = Date.parse("2026-12-07T12:00:00Z");
const SRC = "https://example.com/about";

const startup = (over = {}) => ({
  slug: "acme", name: "Acme Robotics", website_url: "https://www.acme.in", city: "Pune", state: "Maharashtra",
  source_urls: [SRC], verification_status: "verified", last_verified_at: "2026-12-01T00:00:00Z", ...over,
});
const founder = (over = {}) => ({
  slug: "asha-rao", full_name: "Asha Rao", source_urls: [SRC], verification_status: "verified",
  last_verified_at: "2026-12-01T00:00:00Z", ...over,
});

/* ----------------------------------------------------------------------------- keys */

test("keys mirror the generated SQL columns", () => {
  assert.equal(normalizeNameKey("RAZOR-pay!!"), "razorpay");
  assert.equal(normalizeNameKey("  Zoho Corp. "), "zohocorp");
  assert.equal(normalizeNameKey(null), "");
  assert.equal(websiteDomain("https://www.RAZORPAY.com/pricing?x=1"), "razorpay.com");
  assert.equal(websiteDomain("http://acme.in:8080/x"), "acme.in");
  assert.equal(websiteDomain("javascript:alert(1)"), null);
  assert.equal(websiteDomain(undefined), null);
  assert.equal(linkedinKey("https://www.linkedin.com/in/Vidit-Aatrey-A3639120/?trk=x"), "in/vidit-aatrey-a3639120");
  assert.equal(linkedinKey("https://in.linkedin.com/in/vidit-aatrey-a3639120"), "in/vidit-aatrey-a3639120");
  assert.equal(linkedinKey("https://example.com/in/x"), null);
});

/* ----------------------------------------------------------------------------- errors */

test("classifies database errors", () => {
  assert.equal(classifyDirectoryError({ code: "23505", message: "duplicate key" }), "duplicate");
  assert.equal(classifyDirectoryError({ code: "23514", message: "check" }), "invalid");
  assert.equal(classifyDirectoryError({ code: "23503", message: "fk" }), "invalid");
  assert.equal(classifyDirectoryError({ code: "22P02", message: "bad uuid" }), "invalid");
  assert.equal(classifyDirectoryError({ code: "42501", message: "permission denied" }), "session");
  assert.equal(classifyDirectoryError({ code: "PGRST301", message: "JWT expired" }), "session");
  assert.equal(classifyDirectoryError({ code: "PGRST205", message: "Could not find the table" }), "unavailable");
  assert.equal(classifyDirectoryError({ code: "42P01", message: 'relation "x" does not exist' }), "unavailable");
  assert.equal(classifyDirectoryError({ code: "XX000", message: "boom" }), "error");
  assert.equal(classifyDirectoryError(null), "error");
});

/* ----------------------------------------------------------------------------- validation */

test("a minimal startup (slug + name) is valid and optional fields stay absent", () => {
  const r = validateStartupInput({ slug: "tiny-co", name: "Tiny Co" }, { now: NOW });
  assert.equal(r.ok, true);
  assert.deepEqual(r.value, { slug: "tiny-co", name: "Tiny Co" });
});

test("blank optional text becomes null rather than an empty string", () => {
  const r = validateStartupInput({ slug: "tiny-co", name: "Tiny Co", description: "   ", city: null }, { now: NOW });
  assert.equal(r.ok, true);
  assert.equal(r.value.description, null);
  assert.equal(r.value.city, null);
});

test("startup validation rejects each rule the database enforces", () => {
  const bad = (over, fragment) => {
    const r = validateStartupInput({ slug: "ok-slug", name: "Ok Name", ...over }, { now: NOW });
    assert.equal(r.ok, false, JSON.stringify(over));
    assert.ok(r.errors.join(" ").includes(fragment), `${JSON.stringify(over)} -> ${r.errors.join(" | ")}`);
  };
  bad({ slug: "Bad Slug" }, "slug");
  bad({ name: "   " }, "name is required");
  bad({ website_url: "javascript:alert(1)" }, "website_url");
  bad({ website_url: "https://exa mple.com" }, "website_url");
  bad({ linkedin_url: "https://www.linkedin.com/in/someone" }, "company page");
  bad({ stage: "Series Z" }, "stage");
  bad({ founded_year: 1500 }, "founded_year");
  bad({ founded_year: 2020.5 }, "founded_year");
  bad({ source_urls: ["not-a-url"] }, "source_urls");
  bad({ description: "Write to founder@example.com" }, "email");
  bad({ notes: "ping a.b@corp.in" }, "email");
  bad({ verification_status: "maybe" }, "verification_status");
  bad({ field_sources: [] }, "field_sources");
  bad({ field_sources: { city: "https://example.com" } }, "field_sources.city");
  bad({ field_sources: { "Bad Key": [SRC] } }, "invalid field name");
  bad({ last_verified_at: "not a date" }, "valid date");
  bad({ last_verified_at: "2027-06-01T00:00:00Z" }, "future");
});

test("unknown keys are rejected, so email, phone and generated columns cannot be smuggled in", () => {
  for (const key of ["email", "phone", "contact_email", "personal_email", "name_key", "id", "created_at", "country"]) {
    const r = validateStartupInput({ slug: "ok-slug", name: "Ok Name", [key]: "x" }, { now: NOW });
    assert.equal(r.ok, false, key);
    assert.ok(r.errors.some((e) => e.includes(`"${key}"`)), key);
  }
  const f = validateFounderInput({ slug: "ok-slug", full_name: "Ok Name", email: "a@b.co" }, { now: NOW });
  assert.equal(f.ok, false);
});

test("verified needs a date and a source URL, in full and partial mode", () => {
  assert.equal(validateStartupInput(startup(), { now: NOW }).ok, true);
  assert.equal(validateStartupInput(startup({ last_verified_at: undefined }), { now: NOW }).ok, false);
  assert.equal(validateStartupInput(startup({ source_urls: [] }), { now: NOW }).ok, false);
  // partial mode defers the rule to the merged record
  assert.equal(validateStartupInput({ slug: "acme", name: "Acme", verification_status: "verified" }, { partial: true, now: NOW }).ok, true);
  assert.match(verifiedEvidenceProblem({ verification_status: "verified", source_urls: [SRC] }), /last_verified_at/);
  assert.match(verifiedEvidenceProblem({ verification_status: "verified", last_verified_at: "2026-01-01" }), /source URL/);
  assert.equal(verifiedEvidenceProblem({ verification_status: "unverified" }), null);
});

test("dates may be Date objects or ISO strings and are normalised to ISO", () => {
  const r = validateStartupInput({ slug: "ok-slug", name: "Ok Name", last_verified_at: new Date("2026-12-01T00:00:00Z") }, { now: NOW });
  assert.equal(r.ok, true);
  assert.equal(r.value.last_verified_at, "2026-12-01T00:00:00.000Z");
});

test("source URL lists are de-duplicated", () => {
  const r = validateStartupInput({ slug: "ok-slug", name: "Ok Name", source_urls: [SRC, SRC] }, { now: NOW });
  assert.deepEqual(r.value.source_urls, [SRC]);
});

test("founder validation: LinkedIn must be a personal profile, name needs 2+ characters", () => {
  assert.equal(validateFounderInput(founder({ linkedin_url: "https://in.linkedin.com/in/asha-rao-1" }), { now: NOW }).ok, true);
  assert.equal(validateFounderInput(founder({ linkedin_url: "https://www.linkedin.com/company/acme" }), { now: NOW }).ok, false);
  assert.equal(validateFounderInput(founder({ full_name: "A" }), { now: NOW }).ok, false);
  assert.equal(validateFounderInput(founder({ bio: "reach me: a.b@corp.in" }), { now: NOW }).ok, false);
});

test("link validation: both slugs required, role optional", () => {
  assert.equal(validateLinkInput({ startup_slug: "acme", founder_slug: "asha-rao" }, { now: NOW }).ok, true);
  assert.equal(validateLinkInput({ startup_slug: "acme" }, { now: NOW }).ok, false);
  assert.equal(validateLinkInput({ startup_slug: "acme", founder_slug: "asha-rao", role: "X" }, { now: NOW }).ok, false);
});

/* ----------------------------------------------------------------------------- safe merge */

test("buildSafePatch never blanks a value, unions lists, and only moves the date forward", () => {
  const existing = {
    name: "Acme", description: "Old", city: "Pune", founded_year: 2015, source_urls: ["https://a.example/1"],
    field_sources: { city: ["https://a.example/1"] }, last_verified_at: "2026-12-05T00:00:00Z", verification_status: "verified",
  };
  const { patch } = buildSafePatch(
    existing,
    {
      description: null, city: undefined, founded_year: 2016, source_urls: ["https://a.example/1", "https://b.example/2"],
      field_sources: { city: ["https://b.example/2"], state: ["https://b.example/2"] },
      last_verified_at: "2026-12-01T00:00:00Z", verification_status: "unverified",
    },
    { scalarFields: ["name", "description", "city", "founded_year"], listFields: ["source_urls"] },
  );
  assert.equal("description" in patch, false);
  assert.equal("city" in patch, false);
  assert.equal(patch.founded_year, 2016);
  assert.deepEqual(patch.source_urls, ["https://a.example/1", "https://b.example/2"]);
  assert.deepEqual(patch.field_sources, { city: ["https://a.example/1", "https://b.example/2"], state: ["https://b.example/2"] });
  assert.equal("last_verified_at" in patch, false, "older date must not replace a newer one");
  assert.equal("verification_status" in patch, false, "unverified must not downgrade verified");
});

test("buildSafePatch lets needs_review and a newer date through", () => {
  const { patch } = buildSafePatch(
    { name: "Acme", last_verified_at: "2026-12-01T00:00:00Z", verification_status: "verified", source_urls: [] },
    { last_verified_at: "2026-12-06T00:00:00Z", verification_status: "needs_review" },
    { scalarFields: ["name"], listFields: ["source_urls"] },
  );
  assert.equal(patch.last_verified_at, "2026-12-06T00:00:00Z");
  assert.equal(patch.verification_status, "needs_review");
});

test("buildSafePatch returns an empty patch when nothing is new", () => {
  const rec = { name: "Acme", source_urls: ["https://a.example/1"], field_sources: {}, last_verified_at: "2026-12-01T00:00:00Z", verification_status: "verified" };
  const { patch } = buildSafePatch(rec, { name: "Acme", source_urls: ["https://a.example/1"], last_verified_at: "2026-12-01T00:00:00Z" }, { scalarFields: ["name"], listFields: ["source_urls"] });
  assert.deepEqual(patch, {});
});

/* ----------------------------------------------------------------------------- reads */

test("listStartups builds the expected query and clamps paging", async () => {
  const client = fakeClient({ directory_startups: [{ id: "1", slug: "a", name: "A" }] });
  const r = await listStartups(client, { search: "  payments  ", industry: "Fintech", state: "Karnataka", stage: "Seed", verifiedOnly: true, limit: 9999, offset: -5 });
  assert.equal(r.ok, true);
  const call = client.calls[0];
  assert.equal(call.table, "directory_startups");
  assert.ok(!call.select.columns.includes("search_vector"), "search_vector must not be transferred");
  assert.deepEqual(call.select.options, { count: "exact" });
  assert.deepEqual(call.text, { col: "search_vector", q: "payments", o: { type: "websearch", config: "simple" } });
  assert.deepEqual(call.filters.map(([k, c]) => `${k}:${c}`).sort(), ["eq:stage", "eq:verification_status", "ilike:industry", "ilike:state"]);
  assert.deepEqual(call.range, [0, 99], "limit capped at 100, offset floored at 0");
  assert.deepEqual(call.order, ["name", { ascending: true }]);
});

test("listStartups ignores an unknown stage and blank filters, defaults to 20", async () => {
  const client = fakeClient();
  await listStartups(client, { stage: "Series Z", city: "   ", search: "   " });
  const call = client.calls[0];
  assert.equal(call.filters.length, 0);
  assert.equal(call.text, null);
  assert.deepEqual(call.range, [0, 19]);
});

test("escapeLike makes wildcards literal", () => {
  assert.equal(escapeLike("100%_done\\"), "100\\%\\_done\\\\");
});

test("listFounders and read failures are reported, not thrown", async () => {
  const client = fakeClient({}, { failOn: () => ({ code: "PGRST205", message: "Could not find the table" }) });
  const r = await listFounders(client, {});
  assert.deepEqual([r.ok, r.reason], [false, "unavailable"]);
  const denied = await listStartups(fakeClient({}, { failOn: () => ({ code: "42501", message: "permission denied" }) }), {});
  assert.deepEqual([denied.ok, denied.reason], [false, "session"]);
  const thrown = await listStartups({ from() { throw new Error("network"); } }, {});
  assert.deepEqual([thrown.ok, thrown.reason], [false, "error"]);
});

test("getStartupBySlug flattens founders with their role and sorts them", async () => {
  const row = {
    id: "s1", slug: "acme", name: "Acme",
    links: [
      { role: "CTO", source_urls: [SRC], verification_status: "verified", last_verified_at: "2026-12-01T00:00:00Z", founder: { id: "f2", slug: "z", full_name: "Zed Roy" } },
      { role: "CEO", source_urls: [], verification_status: "unverified", last_verified_at: null, founder: { id: "f1", slug: "a", full_name: "Asha Rao" } },
      { role: "ghost", founder: null },
    ],
  };
  const client = { from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: row, error: null }) }) }) }) };
  const r = await getStartupBySlug(client, "acme");
  assert.equal(r.ok, true);
  assert.deepEqual(r.data.founders.map((f) => [f.full_name, f.role]), [["Asha Rao", "CEO"], ["Zed Roy", "CTO"]]);
  assert.equal(r.data.founders[1].link_verification_status, "verified");
  assert.equal("links" in r.data, false);
});

test("get by slug: missing row gives data null, bad slug is invalid", async () => {
  const client = fakeClient();
  const missing = await getFounderBySlug(client, "nobody");
  assert.deepEqual([missing.ok, missing.data], [true, null]);
  const bad = await getStartupBySlug(client, "Not A Slug!");
  assert.deepEqual([bad.ok, bad.reason], [false, "invalid"]);
  assert.equal(client.calls.length, 1, "an invalid slug never reaches the database");
});

/* ----------------------------------------------------------------------------- duplicate detection */

test("findStartupDuplicates reports domain and name matches, and skips the same slug", async () => {
  const client = fakeClient({
    directory_startups: [
      { id: "1", slug: "razorpay", name: "Razorpay", name_key: "razorpay", website_domain: "razorpay.com", city: "Bengaluru" },
      { id: "2", slug: "razorpay-pune", name: "Razorpay", name_key: "razorpay", website_domain: null, city: "Pune" },
    ],
  });
  const r = await findStartupDuplicates(client, { slug: "new-one", name: "RAZOR-pay", website_url: "https://www.razorpay.com/x", city: "bengaluru" });
  assert.equal(r.ok, true);
  const bySlug = Object.fromEntries(r.data.map((d) => [d.record.slug, d.reasons]));
  assert.deepEqual(bySlug.razorpay, ["same_website_domain", "same_name_and_city"]);
  assert.deepEqual(bySlug["razorpay-pune"], ["same_name"]);
  const self = await findStartupDuplicates(client, { slug: "razorpay", name: "Razorpay", website_url: "https://razorpay.com" });
  assert.ok(!self.data.some((d) => d.record.slug === "razorpay"));
});

test("findFounderDuplicates: LinkedIn match across host variants, name match flagged separately", async () => {
  const client = fakeClient({
    directory_founders: [
      { id: "1", slug: "vidit-aatrey", full_name: "Vidit Aatrey", name_key: "viditaatrey", linkedin_key: "in/vidit-aatrey-a3639120" },
      { id: "2", slug: "harshil-mathur", full_name: "Harshil Mathur", name_key: "harshilmathur", linkedin_key: null },
    ],
  });
  const li = await findFounderDuplicates(client, { slug: "x", full_name: "V. Aatrey", linkedin_url: "https://www.linkedin.com/in/Vidit-Aatrey-A3639120/?trk=a" });
  assert.deepEqual(li.data.map((d) => d.reasons), [["same_linkedin_profile"]]);
  const nm = await findFounderDuplicates(client, { slug: "x", full_name: "Harshil  Mathur" });
  assert.deepEqual(nm.data.map((d) => d.reasons), [["same_name"]]);
});

/* ----------------------------------------------------------------------------- safe writes */

test("upsertStartup inserts a new, valid startup", async () => {
  const client = fakeClient();
  const r = await upsertStartup(client, startup(), { now: NOW });
  assert.equal(r.ok, true);
  assert.equal(r.data.action, "inserted");
  assert.equal(client.tables.directory_startups.length, 1);
  assert.equal(client.tables.directory_startups[0].website_domain, "acme.in");
});

test("upsertStartup refuses invalid input before touching the database", async () => {
  const client = fakeClient();
  const r = await upsertStartup(client, { slug: "x-co", name: "X Co", email: "founder@x.co" }, { now: NOW });
  assert.deepEqual([r.ok, r.reason], [false, "invalid"]);
  assert.ok(r.errors.some((e) => e.includes("email")));
  assert.equal(client.calls.length, 0);
});

test("upsertStartup refuses a new verified startup without evidence", async () => {
  const client = fakeClient();
  const r = await upsertStartup(client, { slug: "x-co", name: "X Co", verification_status: "verified" }, { now: NOW });
  assert.deepEqual([r.ok, r.reason], [false, "invalid"]);
  assert.equal(client.tables.directory_startups.length, 0);
});

test("upsertStartup blocks a likely duplicate (same domain) and returns the candidate", async () => {
  const client = fakeClient();
  await upsertStartup(client, startup(), { now: NOW });
  const r = await upsertStartup(client, startup({ slug: "acme-two", name: "Totally Different", website_url: "https://acme.in/pricing" }), { now: NOW });
  assert.deepEqual([r.ok, r.reason], [false, "duplicate"]);
  assert.equal(r.candidates[0].record.slug, "acme");
  assert.deepEqual(r.candidates[0].reasons, ["same_website_domain"]);
  assert.equal(client.tables.directory_startups.length, 1);
});

test("same name in another city needs explicit confirmation", async () => {
  const client = fakeClient();
  await upsertStartup(client, startup({ website_url: undefined }), { now: NOW });
  const other = startup({ slug: "acme-delhi", city: "Delhi", website_url: undefined });
  const blocked = await upsertStartup(client, other, { now: NOW });
  assert.deepEqual([blocked.ok, blocked.reason], [false, "duplicate"]);
  assert.deepEqual(blocked.candidates[0].reasons, ["same_name"]);
  const allowed = await upsertStartup(client, other, { now: NOW, allowSameName: true });
  assert.equal(allowed.ok, true);
  assert.equal(client.tables.directory_startups.length, 2);
});

test("re-running the same upsert changes nothing", async () => {
  const client = fakeClient();
  await upsertStartup(client, startup(), { now: NOW });
  const again = await upsertStartup(client, startup(), { now: NOW });
  assert.equal(again.ok, true);
  assert.equal(again.data.action, "unchanged");
  assert.equal(client.tables.directory_startups.length, 1);
});

test("updating an existing startup keeps data, adds sources, and never blanks fields", async () => {
  const client = fakeClient();
  await upsertStartup(client, startup({ description: "Makes robots.", founded_year: 2016 }), { now: NOW });
  const r = await upsertStartup(
    client,
    { slug: "acme", name: "Acme Robotics", description: null, founded_year: undefined, source_urls: ["https://news.example/acme"], field_sources: { founded_year: ["https://news.example/acme"] }, last_verified_at: "2026-12-05T00:00:00Z" },
    { now: NOW },
  );
  assert.equal(r.ok, true);
  assert.equal(r.data.action, "updated");
  const row = client.tables.directory_startups[0];
  assert.equal(row.description, "Makes robots.");
  assert.equal(row.founded_year, 2016);
  assert.deepEqual(row.source_urls, [SRC, "https://news.example/acme"]);
  assert.deepEqual(row.field_sources, { founded_year: ["https://news.example/acme"] });
  assert.equal(row.last_verified_at, "2026-12-05T00:00:00.000Z");
  assert.equal(row.verification_status, "verified");
});

test("an update cannot downgrade verified to unverified or move the date backwards", async () => {
  const client = fakeClient();
  await upsertStartup(client, startup({ last_verified_at: "2026-12-05T00:00:00Z" }), { now: NOW });
  const r = await upsertStartup(client, { slug: "acme", name: "Acme Robotics", verification_status: "unverified", last_verified_at: "2026-01-01T00:00:00Z" }, { now: NOW });
  assert.equal(r.data.action, "unchanged");
  assert.equal(client.tables.directory_startups[0].verification_status, "verified");
});

test("an update that would collide with another startup is refused", async () => {
  const client = fakeClient();
  await upsertStartup(client, startup(), { now: NOW });
  await upsertStartup(client, startup({ slug: "other", name: "Other Co", website_url: "https://other.in" }), { now: NOW });
  const r = await upsertStartup(client, { slug: "other", name: "Other Co", website_url: "https://www.acme.in/about" }, { now: NOW });
  assert.deepEqual([r.ok, r.reason], [false, "duplicate"]);
  assert.equal(client.tables.directory_startups.find((s) => s.slug === "other").website_url, "https://other.in");
});

test("database errors from a write are classified", async () => {
  const client = fakeClient({}, { failOn: (c) => (c.op === "insert" ? { code: "23505", message: "duplicate key" } : null) });
  const r = await upsertStartup(client, startup(), { now: NOW });
  assert.deepEqual([r.ok, r.reason], [false, "duplicate"]);
});

test("upsertFounder: LinkedIn duplicate always blocks, same name needs confirmation", async () => {
  const client = fakeClient();
  const first = await upsertFounder(client, founder({ linkedin_url: "https://in.linkedin.com/in/asha-rao-1" }), { now: NOW });
  assert.equal(first.data.action, "inserted");
  const li = await upsertFounder(client, founder({ slug: "asha-r", full_name: "A. Rao", linkedin_url: "https://www.linkedin.com/in/Asha-Rao-1/" }), { now: NOW, allowSameName: true });
  assert.deepEqual([li.ok, li.reason], [false, "duplicate"]);
  const sameName = founder({ slug: "asha-rao-2" });
  const blocked = await upsertFounder(client, sameName, { now: NOW });
  assert.deepEqual([blocked.ok, blocked.reason], [false, "duplicate"]);
  const allowed = await upsertFounder(client, sameName, { now: NOW, allowSameName: true });
  assert.equal(allowed.ok, true);
  assert.equal(client.tables.directory_founders.length, 2);
});

test("upsertFounder with only slug and name works, and a later update fills gaps without overwriting", async () => {
  const client = fakeClient();
  const min = await upsertFounder(client, { slug: "min-person", full_name: "Min Person" }, { now: NOW });
  assert.equal(min.data.action, "inserted");
  const filled = await upsertFounder(client, { slug: "min-person", full_name: "Min Person", bio: "Engineer.", city: "Chennai" }, { now: NOW });
  assert.equal(filled.data.action, "updated");
  const again = await upsertFounder(client, { slug: "min-person", full_name: "Min Person", bio: "Different bio.", city: null }, { now: NOW });
  assert.equal(client.tables.directory_founders[0].city, "Chennai");
  assert.equal(again.data.action, "updated", "a non-empty new bio is applied");
  assert.equal(client.tables.directory_founders[0].bio, "Different bio.");
});

test("linkFounderToStartup resolves slugs, links once, and supports several startups per founder", async () => {
  const client = fakeClient();
  await upsertStartup(client, startup(), { now: NOW });
  await upsertStartup(client, startup({ slug: "beta", name: "Beta Labs", website_url: "https://beta.in" }), { now: NOW });
  await upsertFounder(client, founder(), { now: NOW });
  const a = await linkFounderToStartup(client, { startup_slug: "acme", founder_slug: "asha-rao", role: "CEO", source_urls: [SRC], verification_status: "verified", last_verified_at: "2026-12-01T00:00:00Z" }, { now: NOW });
  assert.equal(a.data.action, "inserted");
  const b = await linkFounderToStartup(client, { startup_slug: "beta", founder_slug: "asha-rao", role: "Advisor" }, { now: NOW });
  assert.equal(b.data.action, "inserted");
  assert.equal(client.tables.directory_startup_founders.length, 2);
  const dup = await linkFounderToStartup(client, { startup_slug: "acme", founder_slug: "asha-rao", role: "CEO", source_urls: [SRC] }, { now: NOW });
  assert.equal(dup.data.action, "unchanged");
  assert.equal(client.tables.directory_startup_founders.length, 2);
});

test("linkFounderToStartup rejects unknown slugs and unevidenced verified links", async () => {
  const client = fakeClient();
  await upsertStartup(client, startup(), { now: NOW });
  const noFounder = await linkFounderToStartup(client, { startup_slug: "acme", founder_slug: "nobody" }, { now: NOW });
  assert.deepEqual([noFounder.ok, noFounder.reason], [false, "invalid"]);
  await upsertFounder(client, founder(), { now: NOW });
  const noEvidence = await linkFounderToStartup(client, { startup_slug: "acme", founder_slug: "asha-rao", verification_status: "verified" }, { now: NOW });
  assert.deepEqual([noEvidence.ok, noEvidence.reason], [false, "invalid"]);
  assert.equal(client.tables.directory_startup_founders.length, 0);
});

/* ----------------------------------------------------------------------------- secrets stay on the server */

const ROOT = fileURLToPath(new URL("..", import.meta.url));

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(full, out);
    else if (/\.(ts|tsx|js|jsx|mjs|mts)$/.test(name)) out.push(full);
  }
  return out;
}

const posix = (p) => relative(ROOT, p).split(sep).join("/");

test("the service-role key is only referenced in the admin helper, and never with a NEXT_PUBLIC_ prefix", () => {
  const files = walk(join(ROOT, "src"));
  assert.ok(files.length > 0);
  for (const file of files) {
    const text = readFileSync(file, "utf8");
    const rel = posix(file);
    assert.ok(!/NEXT_PUBLIC_[A-Z_]*(SERVICE|SECRET)/.test(text), `${rel}: a service/secret key must not be NEXT_PUBLIC_`);
    if (/SERVICE_ROLE/i.test(text)) assert.equal(rel, "src/lib/directory/admin.ts", `${rel}: service-role key referenced outside admin.ts`);
  }
});

test("no client component imports the directory admin helper", () => {
  for (const file of walk(join(ROOT, "src"))) {
    const text = readFileSync(file, "utf8");
    const rel = posix(file);
    const isClient = /^\s*["']use client["']/m.test(text.slice(0, 400));
    if (isClient) assert.ok(!/directory\/admin|from\s+["']\.\/admin["']/.test(text), `${rel}: client component imports admin helper`);
  }
});

test("no source file contains a Supabase secret-looking key literal", () => {
  for (const file of walk(join(ROOT, "src"))) {
    const text = readFileSync(file, "utf8");
    assert.ok(!/sb_secret_[A-Za-z0-9_-]{10,}/.test(text), `${posix(file)}: contains a secret key literal`);
    assert.ok(!/eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{10,}/.test(text), `${posix(file)}: contains a JWT literal`);
  }
});
