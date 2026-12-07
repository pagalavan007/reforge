import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  classifyMailDomain,
  emailBelongsToDomain,
  extractPublicEmails,
  isValidEmailSyntax,
  sanitizeDiscoveryResult,
} from "../src/lib/founder-email-discovery/engine.mjs";
import { discoverOfficialEmails, discoveryLimits, getOfficialPage, isOfficialHostname, isPublicAddress, robotsAllows, secureWebsiteUrl } from "../src/lib/founder-email-discovery/service.mjs";

test("email syntax and company-domain checks are conservative", () => {
  assert.equal(isValidEmailSyntax(" Founder@startup.in "), true);
  assert.equal(isValidEmailSyntax("founder..name@startup.in"), false);
  assert.equal(emailBelongsToDomain("founder@team.startup.in", "startup.in"), true);
  assert.equal(emailBelongsToDomain("founder@startup.in.attacker.test", "startup.in"), false);
  assert.equal(emailBelongsToDomain("founder@other.in", "startup.in"), false);
});

test("only public same-domain addresses associated with the founder are returned", () => {
  const html = `<main><h2>Contact Ananya Sharma</h2><p>Reach Ananya at <a href="mailto:ananya@acme.in">ananya@acme.in</a></p><p>support@acme.in</p><p>other@elsewhere.in</p></main>`;
  assert.deepEqual(extractPublicEmails(html, "acme.in", "Ananya Sharma"), [
    { email: "ananya@acme.in", association: "founder_mentioned_near_address" },
  ]);
});

test("an address with a founder name can be associated without inferring it", () => {
  const html = "<p>For details write to founder-dev@acme.in</p>";
  assert.deepEqual(extractPublicEmails(html, "acme.in", "Dev Malhotra"), [
    { email: "founder-dev@acme.in", association: "founder_name_in_address" },
  ]);
});

test("MX records indicate domain mail configuration but never mailbox verification", () => {
  assert.equal(classifyMailDomain([{ exchange: "mx.acme.in" }]).status, "DOMAIN_VALID");
  assert.match(classifyMailDomain([{ exchange: "mx.acme.in" }]).notes, /does not prove the mailbox exists/i);
  assert.equal(classifyMailDomain([]).status, "UNVERIFIED");
});

test("saved results require valid syntax and retain explicit source evidence", () => {
  assert.equal(sanitizeDiscoveryResult({ email: "broken", sourceUrl: "https://acme.in" }), null);
  const item = sanitizeDiscoveryResult({ email: "founder@acme.in", status: "DISCOVERED", verificationStatus: "DOMAIN_VALID", sourceName: "Acme official website", sourceUrl: "https://acme.in/team", association: "founder_name_in_address", confidence: "limited_public_evidence", discoveredAt: "2026-12-01T00:00:00.000Z", notes: "Mailbox has not been verified." });
  assert.equal(item?.status, "DISCOVERED");
  assert.equal(item?.verificationStatus, "DOMAIN_VALID");
  assert.equal(item?.sourceUrl, "https://acme.in/team");
});

test("website URLs and DNS destinations reject unsafe protocols and private networks", () => {
  assert.equal(secureWebsiteUrl("http://acme.in"), null);
  assert.equal(secureWebsiteUrl("https://user:pass@acme.in"), null);
  assert.equal(secureWebsiteUrl("https://acme.in/contact")?.domain, "acme.in");
  assert.equal(secureWebsiteUrl("https://not a valid domain"), null);
  assert.equal(isPublicAddress("127.0.0.1"), false);
  assert.equal(isPublicAddress("10.1.2.3"), false);
  assert.equal(isPublicAddress("169.254.1.1"), false);
  assert.equal(isPublicAddress("8.8.8.8"), true);
  assert.equal(isPublicAddress("::1"), false);
  assert.equal(isPublicAddress("2001:4860:4860::8888"), true);
  assert.equal(discoveryLimits.maxResponseBytes, 1_000_000);
  assert.equal(isOfficialHostname("www.acme.in", "acme.in"), true);
  assert.equal(isOfficialHostname("acme.in", "www.acme.in"), true);
  assert.equal(isOfficialHostname("acme.in.attacker.test", "acme.in"), false);
});

test("official page accepts same-site www and apex redirects and rejects off-domain redirects", async () => {
  const requests = [];
  const options = {
    resolveAddresses: async () => [{ address: "8.8.8.8", family: 4 }],
    request: async (url) => {
      requests.push(url);
      return requests.length === 1
        ? { status: 301, headers: { location: "https://acme.in/team" }, body: "" }
        : { status: 200, headers: { "content-type": "text/html" }, body: "team" };
    },
  };
  assert.equal(await getOfficialPage("https://www.acme.in/team", "acme.in", options), "team");
  assert.deepEqual(requests, ["https://www.acme.in/team", "https://acme.in/team"]);
  await assert.rejects(getOfficialPage("https://www.acme.in/team", "acme.in", {
    ...options,
    request: async () => ({ status: 302, headers: { location: "https://attacker.test/" }, body: "" }),
  }), /off_domain_redirect/);
  await assert.rejects(getOfficialPage("https://acme.in/team", "acme.in", {
    ...options,
    request: async () => ({ status: 302, headers: { location: "http://acme.in/" }, body: "" }),
  }), /unsafe_url/);
  await assert.rejects(getOfficialPage("https://acme.in/team", "acme.in", {
    resolveAddresses: async () => { throw new Error("dns_failure"); },
    request: options.request,
  }), /dns_failure/);
});

test("robots policy blocks disallowed paths but allows listed paths", () => {
  const robots = "User-agent: *\nDisallow: /\nAllow: /contact";
  assert.equal(robotsAllows(robots, "/team"), false);
  assert.equal(robotsAllows(robots, "/contact"), true);
  assert.equal(robotsAllows("", "/"), true);
});

test("missing or unverified website details produce no invented address", async () => {
  const result = await discoverOfficialEmails({ startups: [{ verification_status: "unverified", website_url: "https://acme.in" }, { verification_status: "verified", website_url: null }], founderName: "Unknown Founder" });
  assert.deepEqual(result.results, []);
  assert.equal(result.sitesAttempted, 0);
});

test("discovery scans multiple verified startups and configurable prioritized paths without duplicate contacts", async () => {
  const visited = [];
  const startups = [
    { id: "one", slug: "one", name: "one", verification_status: "verified", website_url: "https://www.one.example" },
    { id: "two", slug: "two", name: "two", verification_status: "verified", website_url: "https://two.example" },
  ];
  const result = await discoverOfficialEmails({
    startups,
    founderName: "Ananya Sharma",
    paths: ["/contact", "/team", "/contact", "//attacker.test/path", "https://elsewhere.test"],
    fetchPage: async (url, rootDomain, { allowNotFound } = {}) => {
      visited.push({ url, rootDomain, allowNotFound });
      if (url.endsWith("robots.txt")) return "User-agent: *\\nAllow: /";
      return '<p>Ananya Sharma founder ananya@one.example</p>';
    },
    resolveMx: async () => [{ exchange: "mx.example" }],
  });
  assert.equal(result.sitesChecked, 2);
  assert.equal(result.pagesAttempted, 4);
  assert.equal(result.results.length, 1);
  assert.equal(result.results[0].startupId, "one");
  assert.equal(result.results[0].sourceUrl, "https://www.one.example/contact");
  assert.ok(visited.every((request) => request.rootDomain === "one.example" || request.rootDomain === "two.example"));
  assert.equal(discoveryLimits.maxPagesPerStartup, 8);
  assert.equal(discoveryLimits.maxScanMs, 22_000);
});

test("discovery stops at its total scan budget and reports incomplete coverage", async () => {
  let now = 0;
  const result = await discoverOfficialEmails({
    startups: [{ name: "Slow", verification_status: "verified", website_url: "https://slow.example" }],
    founderName: "Ananya Sharma",
    maxScanMs: 3_000,
    now: () => now,
    fetchPage: async (url) => { now += 3_100; return url.endsWith("robots.txt") ? "User-agent: *\\nAllow: /" : ""; },
    resolveMx: async () => [],
  });
  assert.equal(result.pagesAttempted, 0);
  assert.equal(result.timeBudgetExhausted, true);
  assert.match(result.warnings.join(" "), /time budget/i);
});

test("discovery gracefully records unavailable sites and DNS failures", async () => {
  const unavailable = await discoverOfficialEmails({
    startups: [{ name: "Broken", verification_status: "verified", website_url: "https://broken.example" }],
    founderName: "Ananya Sharma",
    fetchPage: async () => { throw new Error("dns_failure"); },
  });
  assert.equal(unavailable.sitesAttempted, 1);
  assert.equal(unavailable.sitesChecked, 0);
  assert.deepEqual(unavailable.results, []);
  assert.match(unavailable.warnings[0], /robots\.txt could not be checked/);
});

test("MX DNS failures keep valid discovered addresses as unverified", async () => {
  const result = await discoverOfficialEmails({
    startups: [{ id: "acme", name: "Acme", slug: "acme", verification_status: "verified", website_url: "https://acme.example" }],
    founderName: "Ananya Sharma",
    paths: ["/contact"],
    fetchPage: async (url) => url.endsWith("robots.txt") ? "" : "<p>Ananya Sharma: ananya@acme.example</p>",
    resolveMx: async () => { throw new Error("mx_dns_failure"); },
  });
  assert.equal(result.results[0].verificationStatus, "UNVERIFIED");
  assert.match(result.results[0].notes, /mailbox existence was not checked/i);
});

test("database migration isolates runs and contacts and deduplicates contacts", () => {
  const migration = readFileSync(new URL("../supabase/migrations/20261207210000_founder_email_discovery.sql", import.meta.url), "utf8");
  assert.match(migration, /founder_email_contacts_user_founder_email_key[\s\S]*?\(user_id, founder_id, email_normalized\)/);
  assert.match(migration, /create policy "rf_founder_email_contacts_select_own"[\s\S]*?using \(\(select auth\.uid\(\)\) = user_id\)/);
  assert.match(migration, /create policy "rf_founder_email_discovery_select_own"[\s\S]*?using \(\(select auth\.uid\(\)\) = user_id\)/);
});
