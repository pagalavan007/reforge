import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import test from "node:test";
import {
  generateEmail, normalizeGenerationInput, resolveEmailGenerationProvider, sanitizeUserBackground,
  validateGenerationInput,
} from "../src/lib/email-generation/generator.mjs";

const profile = {
  name: "Aarav Mehta", skills: ["JavaScript", "React"], interests: ["Fintech"],
  projects: ["Built a payment dashboard for neighborhood shops"],
  workExperience: ["Software intern at Northstar Labs"], degree: "B.Tech", branch: "Computer Science", college: "IIT Delhi", experience: "two years",
  contactEmail: "private@example.com", phoneNumber: "555-1234", resumePath: "private-resume.pdf", linkedinUrl: "https://private.example/me",
};
const founder = {
  founderName: "Riya Shah", role: "Co-founder", startupName: "ClearPay", industry: "Fintech · Payments",
  bio: "Riya built products for small businesses before co-founding ClearPay.",
  description: "Payment tools for small retailers", verifiedFounder: true, verifiedStartup: true, verifiedLink: true,
  matchingSkills: ["JavaScript"], matchingInterests: ["Fintech"], matchingProjects: ["payment dashboard"],
  achievement: "invented a new payment protocol",
};

test("background sanitizer excludes private contact fields, URLs, and resume metadata", () => {
  const clean = sanitizeUserBackground(profile);
  const serialized = JSON.stringify(clean);
  assert.doesNotMatch(serialized, /private@example|555-1234|private-resume|private\.example/);
  assert.equal(clean.name, "Aarav Mehta");
});

test("missing profile and incomplete founder records produce general drafts with clear caveats", () => {
  const result = generateEmail({ operation: "generate" }, {}, { founderName: "Unverified Person", startupName: "Unknown Co", verifiedFounder: false, verifiedStartup: false, verifiedLink: false });
  assert.equal(result.ok, true);
  assert.match(result.body, /^Hello,/);
  assert.doesNotMatch(result.body, /Unverified Person|Unknown Co/);
  assert.ok(result.warnings.some((warning) => warning.includes("profile")));
  assert.ok(result.warnings.some((warning) => warning.includes("verified founder")));
});

test("purpose, tone, and length controls change only the intended phrasing and detail", () => {
  const internship = generateEmail({ purpose: "internship", tone: "friendly", length: "short" }, profile, founder);
  const job = generateEmail({ purpose: "job", tone: "professional", length: "detailed" }, profile, founder);
  assert.match(internship.body, /^Hi Riya,/);
  assert.match(internship.body, /internship opportunities/);
  assert.match(job.body, /^Hello Riya,/);
  assert.match(job.body, /current or future job opportunities/);
  assert.match(job.body, /IIT Delhi/);
  assert.ok(job.body.length > internship.body.length);
  for (const purpose of ["collaboration", "introduction"]) {
    assert.ok(generateEmail({ purpose }, profile, founder).body.includes(purpose === "collaboration" ? "collaboration" : "introduce myself"));
  }
  assert.match(generateEmail({ tone: "concise" }, profile, founder).body, /Would you be open to a short conversation\?/);
});

test("generated claims use only approved profile facts and verified founder/startup context", () => {
  const result = generateEmail({ purpose: "introduction", length: "detailed" }, profile, founder);
  assert.match(result.body, /Aarav Mehta/);
  assert.match(result.body, /ClearPay/);
  assert.match(result.body, /Fintech · Payments/);
  assert.match(result.body, /Riya built products for small businesses before co-founding ClearPay/);
  assert.match(result.body, /JavaScript/);
  assert.match(result.body, /Built a payment dashboard for neighborhood shops/);
  assert.doesNotMatch(result.body, /shared connection|previously spoke|invented a new payment protocol|private@example|555-1234/i);
  assert.ok(result.evidence.some((item) => item.source === "profile" && item.value === "JavaScript"));
  assert.ok(result.evidence.some((item) => item.source === "directory" && item.value === "Fintech · Payments"));
  assert.ok(result.evidence.some((item) => item.label === "Founder background" && item.value === founder.bio));
});

test("unverified founder, startup, and relationship fields are never included in generated text", () => {
  const result = generateEmail({ purpose: "job" }, profile, {
    founderName: "Unverified Person", bio: "Secret biography", startupName: "Unverified Co", industry: "Secret Industry", description: "Secret description",
    verifiedFounder: false, verifiedStartup: true, verifiedLink: false,
    matchingSkills: ["JavaScript"], matchingInterests: ["Secret Industry"],
  });
  assert.doesNotMatch(result.body, /Unverified Person|Secret biography|Unverified Co|Secret Industry|Secret description/);
  assert.ok(result.warnings.some((warning) => warning.includes("founder link")));
});

test("selected-text improvement preserves claims and explains its limited local operation", () => {
  const result = generateEmail({ operation: "improve_selection", selectedText: "I just wanted to really discuss our payment dashboard!!" }, profile, founder);
  assert.equal(result.text, "I discuss our payment dashboard!");
  assert.ok(result.warnings[0].includes("does not add facts"));
  assert.equal(generateEmail({ operation: "improve_selection", selectedText: "" }, profile, founder).code, "selection_required");
});

test("shorten and expand require existing text and use profile facts without overwriting the original on the server", () => {
  const long = "I really wanted to introduce myself. My background includes JavaScript. I built a dashboard project. I would be grateful for a short conversation.";
  const shorter = generateEmail({ operation: "shorten", currentBody: long }, profile, founder);
  assert.ok(shorter.text.length < long.length);
  assert.equal(generateEmail({ operation: "shorten", currentBody: "" }, profile, founder).code, "body_required");
  const expanded = generateEmail({ operation: "expand", currentBody: "Hello. I would value a conversation?", purpose: "collaboration" }, profile, founder);
  assert.match(expanded.text, /payment dashboard/);
  assert.match(expanded.text, /Hello\. I would value a conversation\?/);
  assert.equal(generateEmail({ operation: "expand", currentBody: "" }, profile, founder).code, "body_required");
});

test("subject variants reflect the selected purpose and verified startup only", () => {
  const result = generateEmail({ operation: "subject_lines", purpose: "internship" }, profile, founder);
  assert.ok(result.subjectLines.every((subject) => subject.includes("ClearPay")));
  assert.ok(result.subjectLines[0].includes("Internship"));
  assert.ok(generateEmail({ operation: "subject_lines" }, profile, { startupName: "Unverified Co", verifiedStartup: false }).subjectLines.every((subject) => !subject.includes("Unverified")));
});

test("input validation rejects invalid enums, oversized drafts, and malformed founder slugs", () => {
  assert.equal(validateGenerationInput({ purpose: "spam" }).valid, false);
  assert.equal(validateGenerationInput({ operation: "send" }).valid, false);
  assert.equal(validateGenerationInput({ founderSlug: "x".repeat(121) }).valid, false);
  assert.equal(validateGenerationInput({ currentBody: "x".repeat(10001) }).valid, false);
  assert.equal(normalizeGenerationInput({ purpose: "wrong" }).purpose, "introduction");
});

test("provider interface selects local or OpenAI and fails clearly for missing keys or unsupported providers", () => {
  assert.deepEqual(resolveEmailGenerationProvider(undefined), { ok: true, name: "local" });
  assert.equal(resolveEmailGenerationProvider("openai", {}).code, "provider_key_missing");
  assert.equal(resolveEmailGenerationProvider("unknown", {}).code, "provider_unavailable");
  assert.deepEqual(resolveEmailGenerationProvider("openai", { OPENAI_API_KEY: "configured" }), { ok: true, name: "openai" });
});

test("API route authenticates and reloads profile and directory context server-side", () => {
  const root = fileURLToPath(new URL("..", import.meta.url));
  const route = readFileSync(`${root}/src/app/api/email-studio/generate/route.ts`, "utf8");
  assert.match(route, /auth\.getClaims\(\)/);
  assert.match(route, /loadProfile\(supabase, userId\)/);
  assert.match(route, /getDirectoryFounder\(checked\.input\.founderSlug\)/);
  assert.match(route, /bio: founderVerified \? founder\.bio : ""/);
  assert.match(route, /verification_status === "verified"/);
  assert.doesNotMatch(route, /service.role.key|console\.(log|error)|fetch\(/i);
});

test("founder-linked Email Studio entry auto-applies the generated body and chooses a saved public address", () => {
  const root = fileURLToPath(new URL("..", import.meta.url));
  const studio = readFileSync(`${root}/src/components/email-studio/EmailStudio.tsx`, "utf8");
  const page = readFileSync(`${root}/src/app/(app)/email-studio/page.tsx`, "utf8");
  assert.match(studio, /void generate\("generate", true\)/);
  assert.match(studio, /autoApply && operation === "generate" && result\.body/);
  assert.match(studio, /result\.subjectLines\?\.\[0\]/);
  assert.match(page, /initialRecipientEmail = discoveredContacts\[0\]\?\.email \?\? ""/);
  assert.match(page, /\.eq\("user_id", userId\)[\s\S]*?\.eq\("founder_id", initialContext\.founderId\)/);
});

test("discovered-contact API authenticates, scopes by owner and founder, and returns only public evidence", () => {
  const root = fileURLToPath(new URL("..", import.meta.url));
  const route = readFileSync(`${root}/src/app/api/email-studio/contacts/route.ts`, "utf8");
  assert.match(route, /auth\.getClaims\(\)/);
  assert.match(route, /if \(!userId\)[\s\S]*?401/);
  assert.match(route, /\.eq\("user_id", userId\)[\s\S]*?\.eq\("founder_id", founderId\)[\s\S]*?\.eq\("status", "DISCOVERED"\)/);
  assert.match(route, /safeHttpUrl\(row\.source_url\)/);
  assert.match(route, /Cache-Control.*no-store/);
  assert.doesNotMatch(route, /service.role.key|console\.(log|error)|phone|resume/i);
});
