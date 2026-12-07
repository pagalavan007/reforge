/**
 * Pure validators for onboarding (Set 5A). No React, no DOM, no network, so they are easy to test.
 * Each field validator returns an error message, or undefined when the value is fine.
 * The file check never uploads anything: it only looks at the name, size, type and first bytes.
 */
import { validateFullName } from "../auth/validation";
import {
  ARRANGEMENT_OPTIONS,
  DOMAIN_OPTIONS,
  LIMITS,
  OPPORTUNITY_OPTIONS,
  RESUME_MAX_BYTES,
  RESUME_MAX_LABEL,
  RESUME_REQUIRED,
  STAGE_OPTIONS,
  type OnboardingData,
  type PreferencesData,
  type ProfileData,
  type ResumeFile,
  type StepId,
} from "./onboarding-data";

/* ------------------------------------------------------------------ resume */

const DOCX_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const MIME_BY_KIND = { pdf: ["application/pdf"], docx: [DOCX_MIME] } as const;
/** Some browsers and operating systems report nothing useful for a perfectly good file. */
const NEUTRAL_MIME = ["", "application/octet-stream"];

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export type ResumeCheck = { ok: true; file: ResumeFile } | { ok: false; message: string };

type FileMeta = { name: string; size: number; type: string };

/** Name, size and declared type. Synchronous, so it can run on every pick or drop. */
export function checkResumeMeta(file: FileMeta): ResumeCheck {
  const name = file.name.trim();
  const lower = name.toLowerCase();
  const kind = lower.endsWith(".pdf") ? "pdf" : lower.endsWith(".docx") ? "docx" : null;

  if (!kind) {
    if (lower.endsWith(".doc")) {
      return { ok: false, message: "Older .doc files aren’t supported. Save your resume as a PDF or DOCX and try again." };
    }
    return { ok: false, message: "That file type isn’t supported. Choose a PDF or DOCX resume." };
  }
  if (file.size === 0) return { ok: false, message: "That file is empty. Choose a different resume." };
  if (file.size > RESUME_MAX_BYTES) {
    return { ok: false, message: `That file is ${formatBytes(file.size)}. The limit is ${RESUME_MAX_LABEL}.` };
  }
  const declared = (file.type || "").toLowerCase();
  if (!NEUTRAL_MIME.includes(declared) && !(MIME_BY_KIND[kind] as readonly string[]).includes(declared)) {
    return { ok: false, message: `That file doesn’t look like a real ${kind.toUpperCase()}. Choose a different resume.` };
  }
  return { ok: true, file: { name, size: file.size, kind } };
}

/** PDFs start with "%PDF-"; DOCX files are zip archives and start with "PK\x03\x04". */
export function matchesSignature(kind: "pdf" | "docx", bytes: Uint8Array): boolean {
  if (kind === "pdf") {
    return bytes.length >= 5 && bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46 && bytes[4] === 0x2d;
  }
  return bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04;
}

/** Full local check: metadata first, then the first few bytes. Still nothing leaves the device. */
export async function inspectResume(file: File): Promise<ResumeCheck> {
  const meta = checkResumeMeta(file);
  if (!meta.ok) return meta;
  try {
    const head = new Uint8Array(await file.slice(0, 8).arrayBuffer());
    if (!matchesSignature(meta.file.kind, head)) {
      return { ok: false, message: `That file doesn’t look like a real ${meta.file.kind.toUpperCase()}. Choose a different resume.` };
    }
  } catch {
    return { ok: false, message: "We couldn’t read that file. Try choosing it again." };
  }
  return meta;
}

export function validateResume(resume: ResumeFile | null): string | undefined {
  if (RESUME_REQUIRED && !resume) return "Add your resume to continue.";
}

/* -------------------------------------------------------------------- text */

function clean(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

function requiredText(raw: string, label: string, max: number): string | undefined {
  const value = clean(raw);
  if (!value) return `Enter your ${label}.`;
  if (value.length < 2) return `Your ${label} looks too short.`;
  if (value.length > max) return `Keep your ${label} to ${max} characters or fewer.`;
}

function optionalText(raw: string, label: string, max: number): string | undefined {
  if (raw.trim().length > max) return `Keep ${label} to ${max} characters or fewer.`;
}

/* -------------------------------------------------------------------- URLs */

/**
 * Turns what someone typed into an https address, or null when it can't be one.
 * Only http(s) is accepted, credentials in the address are refused, and the host must look real.
 */
export function normalizeUrl(raw: string): string | null {
  const value = raw.trim();
  if (!value || /\s/.test(value)) return null;
  const hasScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(value);
  if (hasScheme && !/^https?:\/\//i.test(value)) return null;
  try {
    const url = new URL(hasScheme ? value : `https://${value}`);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    if (url.username || url.password) return null;
    if (!/^[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/i.test(url.hostname)) return null;
    const plain = url.pathname === "/" && !url.search && !url.hash;
    return plain ? url.origin : url.href;
  } catch {
    return null;
  }
}

function pathSegments(url: string): string[] {
  return new URL(url).pathname.split("/").filter(Boolean);
}

function validateOptionalUrl(raw: string, kind: "site" | "github" | "linkedin"): string | undefined {
  const value = raw.trim();
  if (!value) return;
  if (value.length > LIMITS.urlMax) return `Keep this link to ${LIMITS.urlMax} characters or fewer.`;
  const url = normalizeUrl(value);
  // The saved link is the normalised one (it can gain "https://"), so the limit applies to that.
  if (url && url.length > LIMITS.urlMax) return `Keep this link to ${LIMITS.urlMax} characters or fewer.`;
  if (kind === "site") return url ? undefined : "Enter a valid web address, like https://yourname.dev.";
  if (!url) {
    return kind === "github"
      ? "Use your GitHub profile link, like github.com/username."
      : "Use your LinkedIn profile link, like linkedin.com/in/username.";
  }
  const host = new URL(url).hostname.toLowerCase();
  if (kind === "github") {
    const ok = (host === "github.com" || host === "www.github.com") && pathSegments(url).length >= 1;
    return ok ? undefined : "Use your GitHub profile link, like github.com/username.";
  }
  const ok = (host === "linkedin.com" || host.endsWith(".linkedin.com")) && pathSegments(url).length >= 1;
  return ok ? undefined : "Use your LinkedIn profile link, like linkedin.com/in/username.";
}

/* -------------------------------------------------------------------- tags */

export function normalizeTag(raw: string): string {
  return clean(raw);
}

export type AddTagResult = { list: string[]; error?: string };

/** Adds one tag, ignoring case-insensitive duplicates. Never throws away what's already there. */
export function addTag(list: string[], raw: string, max: number, maxLength: number = LIMITS.tagMax): AddTagResult {
  const tag = normalizeTag(raw);
  if (!tag) return { list };
  if (tag.length > maxLength) return { list, error: `Keep each item to ${maxLength} characters or fewer.` };
  if (list.some((t) => t.toLowerCase() === tag.toLowerCase())) return { list, error: `“${tag}” is already added.` };
  if (list.length >= max) return { list, error: `You can add up to ${max}.` };
  return { list: [...list, tag] };
}

/* ----------------------------------------------------------------- profile */

export type YearRange = { min: number; max: number };
export type ProfileErrors = Partial<Record<keyof ProfileData, string>>;

export function validateProfile(profile: ProfileData, years: YearRange): ProfileErrors {
  const errors: ProfileErrors = {};

  errors.fullName = validateFullName(profile.fullName);
  if (profile.contactEmail.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(profile.contactEmail.trim())) {
    errors.contactEmail = "Enter a valid contact email address.";
  }
  if (profile.contactEmail.length > 254) errors.contactEmail = "Keep the contact email to 254 characters or fewer.";
  if (profile.phoneNumber.length > 40) errors.phoneNumber = "Keep the phone number to 40 characters or fewer.";
  errors.college = requiredText(profile.college, "college or university", LIMITS.collegeMax);
  errors.degree = requiredText(profile.degree, "degree", LIMITS.degreeMax);
  errors.branch = requiredText(profile.branch, "department or branch", LIMITS.branchMax);

  const year = profile.graduationYear.trim();
  if (!year) errors.graduationYear = "Choose your graduation year.";
  else if (!/^\d{4}$/.test(year) || Number(year) < years.min || Number(year) > years.max) {
    errors.graduationYear = `Choose a year between ${years.min} and ${years.max}.`;
  }

  if (profile.skills.length === 0) errors.skills = "Add at least one technical skill.";
  else if (profile.skills.length > LIMITS.skillsMax) errors.skills = `Keep it to ${LIMITS.skillsMax} skills or fewer.`;
  else if (profile.skills.some((s) => s.length > LIMITS.tagMax)) errors.skills = `Keep each skill to ${LIMITS.tagMax} characters or fewer.`;

  if (profile.interests.length === 0) errors.interests = "Add at least one area of interest.";
  else if (profile.interests.length > LIMITS.interestsMax) errors.interests = `Keep it to ${LIMITS.interestsMax} interests or fewer.`;
  else if (profile.interests.some((s) => s.length > LIMITS.tagMax)) errors.interests = `Keep each interest to ${LIMITS.tagMax} characters or fewer.`;

  if (profile.projects.length > 10 || profile.projects.some((s) => s.length > 240)) errors.projects = "Use up to 10 project summaries, each 240 characters or fewer.";
  if (profile.workExperience.length > 10 || profile.workExperience.some((s) => s.length > 240)) errors.workExperience = "Use up to 10 role summaries, each 240 characters or fewer.";

  errors.experience = optionalText(profile.experience, "your experience", LIMITS.experienceMax);
  errors.portfolioUrl = validateOptionalUrl(profile.portfolioUrl, "site");
  errors.githubUrl = validateOptionalUrl(profile.githubUrl, "github");
  errors.linkedinUrl = validateOptionalUrl(profile.linkedinUrl, "linkedin");

  return errors;
}

/* ------------------------------------------------------------- preferences */

export type PreferencesErrors = Partial<Record<keyof PreferencesData, string>>;

function pickErrors(values: string[], allowed: readonly string[], message: string): string | undefined {
  if (values.length === 0) return message;
  if (values.some((v) => !allowed.includes(v))) return "One of those choices isn’t valid. Pick again.";
}

export function validatePreferences(prefs: PreferencesData): PreferencesErrors {
  return {
    domains: pickErrors(prefs.domains, DOMAIN_OPTIONS, "Choose at least one domain."),
    stages: pickErrors(prefs.stages, STAGE_OPTIONS, "Choose at least one startup stage."),
    opportunities: pickErrors(prefs.opportunities, OPPORTUNITY_OPTIONS, "Choose at least one opportunity type."),
    arrangements: pickErrors(prefs.arrangements, ARRANGEMENT_OPTIONS, "Choose at least one work arrangement."),
    goals: optionalText(prefs.goals, "your career goals", LIMITS.goalsMax),
    locations: prefs.locations.length > LIMITS.locationsMax
      ? `Choose at most ${LIMITS.locationsMax} locations.`
      : prefs.locations.some((location) => !location.trim() || location.length > LIMITS.locationMaxLength)
        ? `Each location must be between 1 and ${LIMITS.locationMaxLength} characters.`
        : undefined,
  };
}

/* -------------------------------------------------------------------- flow */

export type StepContext = { resume: ResumeFile | null; data: OnboardingData; years: YearRange };

export function hasErrors(errors: Record<string, string | undefined>): boolean {
  return Object.values(errors).some(Boolean);
}

export function stepIsValid(step: StepId, ctx: StepContext): boolean {
  switch (step) {
    case "resume":
      return !validateResume(ctx.resume);
    case "profile":
      return !hasErrors(validateProfile(ctx.data.profile, ctx.years));
    case "preferences":
      return !hasErrors(validatePreferences(ctx.data.preferences));
    case "review":
      return true;
  }
}
