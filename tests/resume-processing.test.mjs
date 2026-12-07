import assert from "node:assert/strict";
import test from "node:test";
import JSZip from "jszip";
import { extractResume, ResumeExtractionError } from "../src/components/onboarding/resume-extractor.mjs";
import { parseResumeText } from "../src/components/onboarding/resume-parser.mjs";
import {
  buildApprovedProfilePatch,
  parseSuggestionList,
  validateApprovedSuggestions,
} from "../src/components/onboarding/suggestion-approval.mjs";
import { profileFields } from "../src/components/onboarding/profile-fields.mjs";

const sample = [
  "Aarav Mehta",
  "aarav@example.com | +91 98765 43210 | github.com/aarav",
  "EDUCATION",
  "B.Tech in Computer Science, 2022 - Expected Graduation 2026",
  "National Institute of Technology",
  "TECHNICAL SKILLS",
  "TypeScript, React, Python, PostgreSQL",
  "PROJECTS",
  "Campus Connect - Built a student community platform using React and Node.js.",
  "WORK EXPERIENCE",
  "Software Engineering Intern at Acme Labs (May 2025 - Aug 2025)",
  "PROFESSIONAL INTERESTS",
  "Developer tools, Climate technology",
].join("\n");

function makePdf(text) {
  const lines = text.split("\n");
  const stream = lines.map((line, index) => {
    const escaped = line.replaceAll("\\", "\\\\").replaceAll("(", "\\(").replaceAll(")", "\\)");
    return `BT /F1 10 Tf 50 ${780 - index * 16} Td (${escaped}) Tj ET`;
  }).join("\n");
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    `<< /Length ${Buffer.byteLength(stream)} >>\nstream\n${stream}\nendstream`,
  ];
  let pdf = "%PDF-1.4\n";
  const offsets = [0];
  for (const [index, object] of objects.entries()) {
    offsets.push(Buffer.byteLength(pdf));
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
  }
  const xref = Buffer.byteLength(pdf);
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets.slice(1)) pdf += `${String(offset).padStart(10, "0")} 00000 n \n`;
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return new TextEncoder().encode(pdf);
}

async function makeDocx(text) {
  const zip = new JSZip();
  const paragraphs = text.split("\n").map((line) => `<w:p><w:r><w:t>${line.replaceAll("&", "&amp;").replaceAll("<", "&lt;")}</w:t></w:r></w:p>`).join("");
  zip.file("[Content_Types].xml", "<Types xmlns=\"http://schemas.openxmlformats.org/package/2006/content-types\"><Default Extension=\"xml\" ContentType=\"application/xml\"/></Types>");
  zip.file("word/document.xml", `<w:document xmlns:w=\"http://schemas.openxmlformats.org/wordprocessingml/2006/main\"><w:body>${paragraphs}</w:body></w:document>`);
  return zip.generateAsync({ type: "arraybuffer" });
}

function asFile(buffer, name) {
  return { name, arrayBuffer: async () => buffer };
}

test("extracts PDF text and identifies supported profile suggestions", async () => {
  const result = await extractResume(asFile(makePdf(sample), "resume.pdf"), "pdf");
  assert.equal(result.fullName, "Aarav Mehta");
  assert.equal(result.email, "aarav@example.com");
  assert.equal(result.phone, "+91 98765 43210");
  assert.match(result.college, /National Institute of Technology/);
  assert.equal(result.graduationYear, "2026");
  assert.ok(result.skills.includes("TypeScript"));
  assert.match(result.projects[0], /Campus Connect/);
  assert.match(result.workExperience[0], /Acme Labs/);
  assert.deepEqual(result.interests, ["Developer tools", "Climate technology"]);
});

test("extracts DOCX text and identifies profile suggestions", async () => {
  const result = await extractResume(asFile(await makeDocx(sample), "resume.docx"), "docx");
  assert.equal(result.fullName, "Aarav Mehta");
  assert.equal(result.email, "aarav@example.com");
  assert.ok(result.skills.includes("React"));
  assert.match(result.projects[0], /Campus Connect/);
});

test("rejects corrupted and empty or scanned-image-only files with explicit errors", async () => {
  await assert.rejects(extractResume(asFile(new TextEncoder().encode("not a PDF"), "bad.pdf"), "pdf"), (error) => error instanceof ResumeExtractionError && error.code === "corrupt");
  await assert.rejects(extractResume(asFile(new TextEncoder().encode("not a DOCX"), "bad.docx"), "docx"), (error) => error instanceof ResumeExtractionError && error.code === "corrupt");
  await assert.rejects(extractResume(asFile(makePdf(""), "scan.pdf"), "pdf"), (error) => error instanceof ResumeExtractionError && error.code === "empty");
  await assert.rejects(extractResume(asFile(new Uint8Array(), "empty.docx"), "docx"), (error) => error instanceof ResumeExtractionError && error.code === "corrupt");
  await assert.rejects(extractResume(asFile(new Uint8Array(), "resume.txt"), "txt"), (error) => error instanceof ResumeExtractionError && error.code === "unsupported");
});

test("missing information stays blank instead of being guessed", () => {
  const result = parseResumeText("Candidate\nThis resume contains a short biography and nothing else.");
  assert.equal(result.email, "");
  assert.equal(result.graduationYear, "");
  assert.deepEqual(result.skills, []);
  assert.deepEqual(result.projects, []);
});

test("only approved edits are proposed; existing values are never overwritten", () => {
  const profile = { fullName: "Existing Name", contactEmail: "", phoneNumber: "", college: "", degree: "", branch: "", graduationYear: "", skills: ["React"], interests: [], projects: [], workExperience: [], experience: "", portfolioUrl: "", githubUrl: "", linkedinUrl: "" };
  const suggestions = { fullName: "Resume Name", email: "person@example.com", phone: "+1 555 123 4567", college: "Example University", degree: "B.Tech", branch: "Computer Science", graduationYear: "2027", skills: ["React", "TypeScript"], projects: ["Project One"], workExperience: [], interests: ["Climate"], githubUrl: "", linkedinUrl: "" };
  const patch = buildApprovedProfilePatch(profile, suggestions, { contactEmail: "edited@example.com", skills: "React\nTypeScript" }, { fullName: true, contactEmail: true, skills: true, projects: false });
  assert.deepEqual(patch, { contactEmail: "edited@example.com", skills: ["React", "TypeScript"] });
});

test("approved profile values map to the Supabase profile fields", () => {
  const profile = {
    fullName: "Aarav Mehta", contactEmail: "aarav@example.com", phoneNumber: "+91 98765 43210",
    college: "National Institute of Technology", degree: "B.Tech", branch: "Computer Science", graduationYear: "2026",
    skills: ["React", "TypeScript"], interests: ["Climate"], projects: ["Campus Connect"],
    workExperience: ["Software Engineering Intern at Acme Labs"], experience: "", portfolioUrl: "", githubUrl: "", linkedinUrl: "",
  };
  const fields = profileFields(profile, (value) => value || null);
  assert.equal(fields.contact_email, "aarav@example.com");
  assert.equal(fields.phone_number, "+91 98765 43210");
  assert.deepEqual(fields.projects, ["Campus Connect"]);
  assert.deepEqual(fields.work_experience, ["Software Engineering Intern at Acme Labs"]);
  assert.deepEqual(fields.skills, ["React", "TypeScript"]);
});

test("validates approved list limits without silently discarding excess values", () => {
  const existingSkills = Array.from({ length: 18 }, (_, i) => `Skill${i + 1}`);
  const profile = {
    fullName: "",
    contactEmail: "",
    phoneNumber: "",
    college: "",
    degree: "",
    branch: "",
    graduationYear: "",
    skills: existingSkills,
    interests: [],
    projects: [],
    workExperience: [],
    experience: "",
    portfolioUrl: "",
    githubUrl: "",
    linkedinUrl: "",
  };
  const suggestions = {
    fullName: "",
    email: "",
    phone: "",
    college: "",
    degree: "",
    branch: "",
    graduationYear: "",
    skills: ["React", "TypeScript", "Next.js", "PostgreSQL"],
    projects: ["Built ReachForge, an AI-free resume parser, using React and Node"],
    workExperience: [],
    interests: [],
    githubUrl: "github.com/aarav",
    linkedinUrl: "",
  };

  // 18 existing + 4 new = 22 > 20: validation catches it clearly, and buildApprovedProfilePatch does NOT silently drop it.
  const invalid = validateApprovedSuggestions(profile, suggestions, {}, { skills: true, projects: true, githubUrl: true });
  assert.equal(invalid.valid, false);
  assert.match(invalid.errors.skills, /limit is 20/i);
  assert.equal(invalid.patch.githubUrl, "https://github.com/aarav");
  assert.deepEqual(invalid.patch.projects, ["Built ReachForge, an AI-free resume parser, using React and Node"]);

  const preservedPatch = buildApprovedProfilePatch(profile, suggestions, {}, { skills: true });
  assert.equal(preservedPatch.skills.length, 22);

  // After user trims 2 items in edits, validation passes cleanly.
  const fixed = validateApprovedSuggestions(
    profile,
    suggestions,
    { skills: "React\nTypeScript" },
    { skills: true, projects: true, githubUrl: true },
  );
  assert.equal(fixed.valid, true);
  assert.equal(fixed.patch.skills.length, 20);
  assert.deepEqual(parseSuggestionList("projects", "Project A, with commas\nProject B"), [
    "Project A, with commas",
    "Project B",
  ]);
});

test("rejects empty DOCX with distinct document message and preserves empty error code", async () => {
  const emptyDocx = await makeDocx("");
  await assert.rejects(
    extractResume(asFile(emptyDocx, "blank.docx"), "docx"),
    (error) => error instanceof ResumeExtractionError && error.code === "empty" && /this document/i.test(error.message),
  );
});
