import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const data = JSON.parse(readFileSync(new URL("../data/directory/iitm-incubation-portfolio.json", import.meta.url), "utf8"));
const expansion = JSON.parse(readFileSync(new URL("../data/directory/ecosystem-expansion-20261207.json", import.meta.url), "utf8"));
const pageSources = {
  1: "https://rtbi.in/incubationiitm/portfolio.html",
  2: "https://rtbi.in/incubationiitm/portfolio/all-startups/page2.html",
  3: "https://rtbi.in/incubationiitm/portfolio/all-startups/page3.html",
};
const founderSlug = (name) => name.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

test("curated IITM portfolio batch has source-backed, unique directory records", () => {
  assert.equal(data.startups.length, 97);
  assert.ok(data.startups.every((startup) => startup.founders.length > 0));
  assert.ok(data.startups.every((startup) => pageSources[startup.page]));
  assert.equal(new Set(data.startups.map((startup) => startup.slug)).size, data.startups.length);

  const founders = new Map();
  for (const startup of data.startups) {
    assert.match(startup.slug, /^[a-z0-9]+(?:-[a-z0-9]+)*$/);
    if (startup.website) assert.match(startup.website, /^https:\/\//);
    for (const name of startup.founders) {
      const slug = founderSlug(name);
      assert.match(slug, /^[a-z0-9]+(?:-[a-z0-9]+)*$/);
      assert.ok(!/[^\s@]+@[^\s@]+\.[^\s@]+/.test(name));
      assert.ok(!founders.has(slug) || founders.get(slug) === name, `conflicting names for ${slug}`);
      founders.set(slug, name);
    }
  }
  assert.equal(founders.size, 190);
  assert.equal(data.startups.reduce((sum, startup) => sum + startup.founders.length, 0), 204);
});

test("IITM batch does not duplicate any of the existing seeded founder slugs", () => {
  const existing = [];
  for (const file of [
    "../supabase/migrations/20261207150000_seed_indian_startups.sql",
    "../supabase/migrations/20261207220000_expand_founder_directory.sql",
  ]) {
    const sql = readFileSync(new URL(file, import.meta.url), "utf8");
    const founderInsert = sql.split("insert into public.directory_founders")[1]?.split("on conflict")[0] ?? "";
    for (const match of founderInsert.matchAll(/\(\s*'([^']+)',\s*'([^']+)'/g)) existing.push(match[1]);
  }
  const imported = new Set(data.startups.flatMap((startup) => startup.founders.map(founderSlug)));
  assert.ok(existing.length > 0);
  assert.deepEqual(existing.filter((slug) => imported.has(slug)), []);
});

test("cross-ecosystem additions have sourced, non-duplicate records and relationship evidence", () => {
  assert.deepEqual(expansion.startups.map((startup) => startup.slug), ["postman", "skyroot-aerospace", "fynd", "ofbusiness", "firstcry"]);
  assert.equal(expansion.startups.length, 5);
  assert.equal(expansion.startups.reduce((sum, startup) => sum + startup.founders.length, 0), 13);
  assert.ok(expansion.startups.every((startup) => startup.website_url && startup.city && startup.state && startup.industry));
  assert.ok(expansion.startups.every((startup) => startup.source_urls.every((source) => /^https:\/\//.test(source))));
  for (const startup of expansion.startups) {
    for (const field of ["name", "description", "website_url", "industry", "city", "state"]) {
      assert.ok(startup.field_sources[field]?.length, `${startup.slug}.${field} needs a source`);
    }
    for (const founder of startup.founders) {
      assert.ok(founder.source_urls?.length, `${founder.full_name} needs source evidence`);
      assert.ok(founder.field_sources?.full_name?.length, `${founder.full_name} needs name evidence`);
      assert.ok(founder.role);
    }
  }
  const existingFounderSlugs = new Set(data.startups.flatMap((startup) => startup.founders.map(founderSlug)));
  assert.deepEqual(expansion.startups.flatMap((startup) => startup.founders.map((founder) => founderSlug(founder.full_name))).filter((slug) => existingFounderSlugs.has(slug)), []);
  assert.equal(new Set(expansion.startups.map((startup) => startup.website_url.toLowerCase().replace(/^https:\/\/(www\.)?/, ""))).size, expansion.startups.length);
  assert.deepEqual(new Set(expansion.startups.map((startup) => startup.stage ?? null)), new Set(["Series B and later", null, "Public"]));
});
