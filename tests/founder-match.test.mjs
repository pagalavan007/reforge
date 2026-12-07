import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { backgroundFromSaved, DEFAULT_MATCH_WEIGHTS, exploreFounderAlternatives, profileDirectorySearchTerms, rankFounderCards, recommendFounders, scoreFounder } from "../src/lib/matching/founder-match.mjs";

const background = {
  skills: ["React", "JavaScript", "Machine Learning"],
  interests: ["Fintech", "payments"],
  domains: ["Financial technology"],
  projects: ["Built a payments dashboard for small businesses"],
  workExperience: ["Software intern at Acme Labs"],
  college: "IIT Delhi",
  degree: "B.Tech",
  branch: "Computer Science",
  experience: "2 years",
  goals: "Build accessible financial products",
  preferredLocations: ["Bengaluru"],
};

const candidate = {
  founder_id: "founder-1", founder_slug: "founder-one", full_name: "Founder One",
  startup_id: "startup-1", startup_name: "Acme Pay",
  role: "Co-founder and CTO", industry: "Fintech", sub_industry: "Payments",
  startup_description: "Payments tools for small businesses using React and JavaScript.",
  founder_bio: "IIT Delhi alumnus and former software intern at Acme Labs.",
  startup_city: "Bengaluru", startup_state: "Karnataka", stage: "Seed",
  startup_verification_status: "verified", founder_verification_status: "verified", link_verification_status: "verified",
};

test("weights are documented, configurable, and default to the published values", () => {
  assert.deepEqual(DEFAULT_MATCH_WEIGHTS, { skill: 30, industry: 25, education: 20, project: 15, location: 10 });
  assert.equal(scoreFounder(background, candidate, { weights: { skill: 100, industry: 0, education: 0, project: 0, location: 0 } }).scoredWeight, 100);
});

test("profile search terms are bounded, ordered by profile fields and omit generic filler", () => {
  const terms = profileDirectorySearchTerms(background, 8);
  assert.equal(terms.length, 8);
  assert.equal(terms[0], "react");
  assert.ok(terms.includes("javascript"));
  assert.ok(!terms.includes("software"));
  assert.ok(!terms.includes("intern"));
  assert.deepEqual(profileDirectorySearchTerms({ skills: ["..."], interests: [] }), []);
});

test("strong matches explain real skill and industry overlaps", () => {
  const match = scoreFounder(background, candidate);
  assert.equal(match.tier, "strong");
  assert.ok(match.score >= 60);
  assert.ok(match.factors.find((factor) => factor.id === "skill").overlaps.some((overlap) => overlap.text === "React"));
  assert.ok(match.factors.find((factor) => factor.id === "industry").overlaps.some((overlap) => overlap.text === "Fintech"));
  assert.ok(match.strongest.length >= 2);
  assert.equal(match.factors.find((factor) => factor.id === "location").overlaps[0].text, "Bengaluru");
});

test("partial, zero-overlap, and insufficient-information matches stay distinct", () => {
  const partial = scoreFounder({ skills: ["Rust"] }, { ...candidate, startup_description: "B2B insurance software." });
  assert.equal(partial.tier, "partial");
  assert.equal(partial.factors.find((factor) => factor.id === "skill").score, 0);
  const weak = scoreFounder({ skills: ["Rust"] }, { ...candidate, industry: "Insurance", startup_description: "Insurance software." });
  assert.equal(weak.tier, "partial");
  assert.equal(weak.score, 0);
  const empty = scoreFounder({}, candidate);
  assert.equal(empty.tier, "insufficient");
  assert.equal(empty.score, null);
  assert.ok(empty.gaps.some((gap) => gap.includes("profile")));
});

test("zero-overlap recommendation fallback offers distinct alternatives without relabeling them as matches", () => {
  const ranked = [
    { founderId: "f-1", tier: "partial", score: 0 },
    { founderId: "f-1", tier: "insufficient", score: null },
    { founderId: "f-2", tier: "insufficient", score: null },
  ];
  assert.deepEqual(recommendFounders(ranked), []);
  assert.deepEqual(exploreFounderAlternatives(ranked), [ranked[0], ranked[2]]);
});

test("missing profile data and incomplete public records do not crash or invent evidence", () => {
  assert.equal(scoreFounder(null, null).tier, "insufficient");
  const incomplete = scoreFounder(background, { founder_id: "x", startup_id: "y", startup_name: "Unknown Co", startup_verification_status: "unverified" });
  assert.equal(incomplete.tier, "insufficient");
  assert.ok(incomplete.gaps.some((gap) => gap.includes("not verified")));
  assert.deepEqual(recommendFounders([incomplete]), []);
});

test("unverified founder, startup, and relationship fields are excluded from evidence", () => {
  const unverified = scoreFounder(background, {
    ...candidate,
    founder_verification_status: "needs_review",
    startup_verification_status: "needs_review",
    link_verification_status: "unverified",
  });
  assert.equal(unverified.tier, "insufficient");
  assert.ok(unverified.factors.every((factor) => factor.overlaps.length === 0));
  assert.equal(unverified.score, null);
});

test("ranking is deterministic and deduplicates a founder across startup links", () => {
  const cards = [candidate, { ...candidate, startup_id: "startup-2", startup_name: "Acme Pay Labs" }];
  const first = rankFounderCards(background, cards);
  const second = rankFounderCards(background, cards);
  assert.deepEqual(first, second);
  assert.equal(recommendFounders(first, 3).filter((match) => match.founderId === "founder-1").length, 1);
});

test("saved background uses approved fields and excludes contact details and resume paths", () => {
  const saved = { data: { profile: { ...background, contactEmail: "private@example.com", phoneNumber: "555", resumePath: "private.pdf" }, preferences: { domains: ["Fintech"], goals: "Build products" } } };
  const extracted = backgroundFromSaved(saved);
  assert.deepEqual(extracted.skills, background.skills);
  assert.equal(JSON.stringify(extracted).includes("private@example.com"), false);
  assert.equal(JSON.stringify(extracted).includes("private.pdf"), false);
});

test("discovery profile reads are scoped to the authenticated user id", () => {
  const root = fileURLToPath(new URL("..", import.meta.url));
  const source = readFileSync(`${root}/src/components/onboarding/profile-storage.ts`, "utf8");
  assert.match(source, /select\(LOCATION_PROFILE_SELECT\)\.eq\("id", userId\)/);
  assert.match(source, /select\(PROFILE_WITHOUT_LOCATIONS_SELECT\)\.eq\("id", userId\)/);
  assert.match(source, /select\(BASE_PROFILE_SELECT\)\.eq\("id", userId\)/);
});
