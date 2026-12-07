/**
 * Loading and saving the onboarding profile (Set 5B + Set 5C).
 *
 * Every call runs as the signed-in person: the Supabase client carries their session, so the
 * Row Level Security rules in supabase/migrations decide what may be read or written. Nothing here
 * uses a service-role key, and nothing here reads secrets: the client is passed in by the caller.
 *
 * No React, no DOM. It works with the browser client (saving) and the server client (loading).
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  createInitialData,
  type OnboardingData,
  type PreferencesData,
  type ProfileData,
  type ResumeFile,
} from "./onboarding-data";
import { normalizeUrl } from "./validation";
import { profileFields } from "./profile-fields.mjs";

export const RESUME_BUCKET = "resumes";

const RESUME_MIME: Record<ResumeFile["kind"], string> = {
  pdf: "application/pdf",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
};

/** What the database holds for this person, shaped like the onboarding form. */
export type SavedProfile = {
  data: OnboardingData;
  resume: ResumeFile | null;
  completed: boolean;
};

export type SaveResult = { ok: true } | { ok: false; message: string };
export type LoadResult =
  | { ok: true; saved: SavedProfile; extendedColumnsMissing?: boolean; locationsColumnMissing?: boolean }
  | { ok: false; message: string };

export const BASE_PROFILE_COLUMNS = [
  "full_name",
  "college",
  "degree",
  "branch",
  "graduation_year",
  "skills",
  "interests",
  "experience",
  "portfolio_url",
  "github_url",
  "linkedin_url",
  "preferred_domains",
  "preferred_stages",
  "opportunity_types",
  "work_arrangements",
  "career_goals",
  "resume_path",
  "resume_file_name",
  "resume_file_size",
  "onboarding_completed",
] as const;

export const EXTENDED_PROFILE_COLUMNS = [
  "contact_email",
  "phone_number",
  "projects",
  "work_experience",
] as const;

const ALL_PROFILE_SELECT = [...BASE_PROFILE_COLUMNS, ...EXTENDED_PROFILE_COLUMNS].join(", ");
const LOCATION_PROFILE_SELECT = `${ALL_PROFILE_SELECT}, preferred_locations`;
const PROFILE_WITHOUT_LOCATIONS_SELECT = ALL_PROFILE_SELECT;
const BASE_PROFILE_SELECT = BASE_PROFILE_COLUMNS.join(", ");

/* ------------------------------------------------------------------ errors */

type ErrorLike = { message?: unknown; code?: unknown; status?: unknown; statusCode?: unknown };

export function isMissingColumnError(error: unknown): boolean {
  const e: ErrorLike = typeof error === "object" && error !== null ? (error as ErrorLike) : {};
  const text = String(e.message ?? "").toLowerCase();
  const code = String(e.code ?? "");
  return (
    code === "42703" ||
    code === "PGRST204" ||
    (text.includes("column") && text.includes("does not exist")) ||
    (text.includes("could not find") && text.includes("column"))
  );
}

function mentionsExtendedColumn(text: string): boolean {
  return EXTENDED_PROFILE_COLUMNS.some((col) => text.includes(col));
}

function hasExtendedValues(fields: Record<string, unknown>): boolean {
  const contactEmail = typeof fields.contact_email === "string" ? fields.contact_email.trim() : "";
  const phoneNumber = typeof fields.phone_number === "string" ? fields.phone_number.trim() : "";
  const projects = Array.isArray(fields.projects) ? fields.projects : [];
  const workExperience = Array.isArray(fields.work_experience) ? fields.work_experience : [];
  return Boolean(contactEmail || phoneNumber || projects.length > 0 || workExperience.length > 0);
}

function stripExtendedFields(fields: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = { ...fields };
  for (const col of EXTENDED_PROFILE_COLUMNS) delete out[col];
  return out;
}

const MISSING_SET_5C_MESSAGE =
  "Your Supabase database does not have the Set 5C profile columns yet (contact_email, phone_number, projects, work_experience). Apply migration 20261207130000_resume_processing_profile_fields.sql in Supabase, or clear those optional fields to continue. Your entries are still preserved here.";
const MISSING_LOCATIONS_MESSAGE = "Your Supabase database does not support preferred locations yet. Apply migration 20261207232100_profile_preferred_locations.sql to save them. Your other profile details are still preserved.";

/** Turns a Supabase error into one calm, accurate sentence. Raw error text is never shown to the person. */
export function describeStorageError(error: unknown, action: "load" | "save" | "resume" = "save"): string {
  const e: ErrorLike = typeof error === "object" && error !== null ? (error as ErrorLike) : {};
  const text = String(e.message ?? "").toLowerCase();
  const code = String(e.code ?? "");
  const status = Number(e.status ?? e.statusCode ?? 0);

  if (text.includes("bucket not found") || text.includes("nosuchbucket")) {
    return "Resume storage isn’t set up yet. Ensure the private ‘resumes’ bucket and storage policies from migration 20261207120000_onboarding_profiles_and_resumes.sql are applied in Supabase.";
  }
  if (code === "42P01" || code === "PGRST205" || (text.includes("relation") && text.includes("does not exist"))) {
    return "The profiles table isn’t set up yet. Apply migration 20261207120000_onboarding_profiles_and_resumes.sql in Supabase, then try again.";
  }
  if (isMissingColumnError(error)) {
    if (mentionsExtendedColumn(text)) return MISSING_SET_5C_MESSAGE;
    return "Your Supabase profiles table is missing an expected column. Verify that migrations 20261207120000_onboarding_profiles_and_resumes.sql and 20261207130000_resume_processing_profile_fields.sql are applied, then try again.";
  }
  if (code === "PGRST301" || status === 401 || text.includes("jwt")) {
    return "Your session has expired. Sign in again in a new tab, then retry. What you entered is still on this page.";
  }
  if (code === "42501" || status === 403 || text.includes("row-level security") || text.includes("not authorized")) {
    return action === "resume"
      ? "We couldn’t verify your account for resume storage. Sign in again in a new tab, then retry. If it keeps happening, verify the storage RLS policies in Supabase."
      : "We couldn’t verify your account for this action. Sign in again in a new tab, then retry. If it keeps happening, verify the profiles RLS policies in Supabase.";
  }
  if (code === "23514") {
    return "Some details didn’t pass database validation (such as field lengths, URLs, or list limits). Review your entries and try again.";
  }
  if (status === 413 || text.includes("too large") || text.includes("maximum allowed size")) {
    return "That resume is larger than 5 MB. Choose a smaller file.";
  }
  if (status === 415 || text.includes("mime type")) {
    return "Only PDF or DOCX resumes are accepted.";
  }
  if (text.includes("failed to fetch") || text.includes("network") || text.includes("load failed")) {
    return "We couldn’t reach the server. Check your connection and try again.";
  }
  if (action === "load") {
    return "Something went wrong while loading your profile. Please try again.";
  }
  if (action === "resume") {
    return "Something went wrong while saving your resume. Your file and form entries are still here, so please try again.";
  }
  return "Something went wrong while saving. Your details are still here, so please try again.";
}

/* ----------------------------------------------------------------- mapping */

type ProfileRow = {
  full_name: string | null;
  contact_email?: string | null;
  phone_number?: string | null;
  college: string | null;
  degree: string | null;
  branch: string | null;
  graduation_year: number | null;
  skills: string[] | null;
  interests: string[] | null;
  projects?: string[] | null;
  work_experience?: string[] | null;
  experience: string | null;
  portfolio_url: string | null;
  github_url: string | null;
  linkedin_url: string | null;
  preferred_domains: string[] | null;
  preferred_stages: string[] | null;
  opportunity_types: string[] | null;
  work_arrangements: string[] | null;
  career_goals: string | null;
  resume_path: string | null;
  resume_file_name: string | null;
  resume_file_size: number | null;
  onboarding_completed: boolean | null;
  preferred_locations?: string[] | null;
};

function textOrNull(value: string): string | null {
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

export function rowToSaved(row: ProfileRow | null): SavedProfile {
  if (!row) return { data: createInitialData(), resume: null, completed: false };

  const kind: ResumeFile["kind"] = row.resume_path?.toLowerCase().endsWith(".docx") ? "docx" : "pdf";
  const resume: ResumeFile | null = row.resume_path
    ? { name: row.resume_file_name ?? `resume.${kind}`, size: row.resume_file_size ?? 0, kind }
    : null;

  return {
    data: {
      profile: {
        fullName: row.full_name ?? "",
        contactEmail: row.contact_email ?? "",
        phoneNumber: row.phone_number ?? "",
        college: row.college ?? "",
        degree: row.degree ?? "",
        branch: row.branch ?? "",
        graduationYear: row.graduation_year ? String(row.graduation_year) : "",
        skills: row.skills ?? [],
        interests: row.interests ?? [],
        projects: row.projects ?? [],
        workExperience: row.work_experience ?? [],
        experience: row.experience ?? "",
        portfolioUrl: row.portfolio_url ?? "",
        githubUrl: row.github_url ?? "",
        linkedinUrl: row.linkedin_url ?? "",
      },
      preferences: {
        domains: row.preferred_domains ?? [],
        stages: row.preferred_stages ?? [],
        opportunities: row.opportunity_types ?? [],
        arrangements: row.work_arrangements ?? [],
        goals: row.career_goals ?? "",
        locations: row.preferred_locations ?? [],
      },
    },
    resume,
    completed: row.onboarding_completed === true,
  };
}

function preferenceFields(q: PreferencesData) {
  return {
    preferred_domains: q.domains,
    preferred_stages: q.stages,
    opportunity_types: q.opportunities,
    work_arrangements: q.arrangements,
    career_goals: textOrNull(q.goals),
    preferred_locations: q.locations,
  };
}

function resumeFields(userId: string, meta: ResumeFile) {
  return {
    resume_path: `${userId}/resume.${meta.kind}`,
    resume_file_name: meta.name.slice(0, 255),
    resume_file_size: meta.size >= 1 ? meta.size : null,
  };
}

/* ------------------------------------------------------------------- load */

/**
 * Reads the signed-in person's own row (row security hides every other one).
 * Falls back gracefully to Set 5B columns if Set 5C columns have not been migrated yet.
 */
export async function loadProfile(supabase: SupabaseClient, userId: string): Promise<LoadResult> {
  const { data, error } = await supabase.from("profiles").select(LOCATION_PROFILE_SELECT).eq("id", userId).maybeSingle();
  if (!error) {
    return { ok: true, saved: rowToSaved((data as unknown as ProfileRow | null) ?? null), extendedColumnsMissing: false, locationsColumnMissing: false };
  }

  if (isMissingColumnError(error)) {
    const withoutLocations = await supabase.from("profiles").select(PROFILE_WITHOUT_LOCATIONS_SELECT).eq("id", userId).maybeSingle();
    if (!withoutLocations.error) {
      return { ok: true, saved: rowToSaved((withoutLocations.data as unknown as ProfileRow | null) ?? null), extendedColumnsMissing: false, locationsColumnMissing: true };
    }
    if (isMissingColumnError(withoutLocations.error)) {
      const fallback = await supabase.from("profiles").select(BASE_PROFILE_SELECT).eq("id", userId).maybeSingle();
      if (!fallback.error) return { ok: true, saved: rowToSaved((fallback.data as unknown as ProfileRow | null) ?? null), extendedColumnsMissing: true, locationsColumnMissing: true };
      return { ok: false, message: describeStorageError(fallback.error, "load") };
    }
    return { ok: false, message: describeStorageError(withoutLocations.error, "load") };
  }

  return { ok: false, message: describeStorageError(error, "load") };
}

/* ------------------------------------------------------------------- save */

/**
 * Inserts the row if it is missing, otherwise updates only the columns given.
 * If Set 5C columns are missing in the database:
 *   - When all Set 5C fields are empty, saves the Set 5B fields seamlessly.
 *   - When the user entered Set 5C data, fails with an accurate Set 5C message without discarding data or marking complete.
 */
async function upsertProfile(supabase: SupabaseClient, userId: string, fields: Record<string, unknown>): Promise<SaveResult> {
  const { error } = await supabase.from("profiles").upsert({ id: userId, ...fields }, { onConflict: "id" });
  if (!error) return { ok: true };

  if ("preferred_locations" in fields && isMissingColumnError(error) && String((error as ErrorLike)?.message ?? "").toLowerCase().includes("preferred_locations")) {
    const locations = Array.isArray(fields.preferred_locations) ? fields.preferred_locations : [];
    if (locations.length) return { ok: false, message: MISSING_LOCATIONS_MESSAGE };
    const compatible = { ...fields };
    delete compatible.preferred_locations;
    const retry = await supabase.from("profiles").upsert({ id: userId, ...compatible }, { onConflict: "id" });
    return retry.error ? { ok: false, message: describeStorageError(retry.error, "save") } : { ok: true };
  }

  const includesExtended = EXTENDED_PROFILE_COLUMNS.some((col) => col in fields);
  if (includesExtended && isMissingColumnError(error)) {
    if (hasExtendedValues(fields)) {
      return { ok: false, message: MISSING_SET_5C_MESSAGE };
    }
    const baseOnly = stripExtendedFields(fields);
    const retry = await supabase.from("profiles").upsert({ id: userId, ...baseOnly }, { onConflict: "id" });
    return retry.error ? { ok: false, message: describeStorageError(retry.error, "save") } : { ok: true };
  }

  return { ok: false, message: describeStorageError(error, "save") };
}

export function saveProfileDetails(supabase: SupabaseClient, userId: string, profile: ProfileData): Promise<SaveResult> {
  return upsertProfile(supabase, userId, profileFields(profile, normalizeUrl));
}

export function savePreferences(supabase: SupabaseClient, userId: string, prefs: PreferencesData): Promise<SaveResult> {
  return upsertProfile(supabase, userId, preferenceFields(prefs));
}

/** Uploads to <user id>/resume.<pdf|docx>; a second upload simply replaces the first. */
async function uploadResumeFile(supabase: SupabaseClient, userId: string, file: File, kind: ResumeFile["kind"]): Promise<SaveResult> {
  const { error } = await supabase.storage
    .from(RESUME_BUCKET)
    .upload(`${userId}/resume.${kind}`, file, { upsert: true, contentType: RESUME_MIME[kind], cacheControl: "0" });
  return error ? { ok: false, message: describeStorageError(error, "resume") } : { ok: true };
}

/** After switching between PDF and DOCX the old file is removed. Best effort: a leftover is harmless. */
async function removeReplacedResume(supabase: SupabaseClient, userId: string, previous: ResumeFile | null, current: ResumeFile) {
  if (!previous || previous.kind === current.kind) return;
  try {
    await supabase.storage.from(RESUME_BUCKET).remove([`${userId}/resume.${previous.kind}`]);
  } catch {
    /* ignored on purpose */
  }
}

/** Uploads the file, then records its path. If the upload fails, the profile row is left untouched. */
export async function saveResume(
  supabase: SupabaseClient,
  userId: string,
  file: File,
  meta: ResumeFile,
  previous: ResumeFile | null,
): Promise<SaveResult> {
  const uploaded = await uploadResumeFile(supabase, userId, file, meta.kind);
  if (!uploaded.ok) return uploaded;
  const saved = await upsertProfile(supabase, userId, resumeFields(userId, meta));
  if (!saved.ok) return saved;
  await removeReplacedResume(supabase, userId, previous, meta);
  return { ok: true };
}

/**
 * The last step. Uploads the resume if it is still on the device, then writes everything in one
 * statement together with onboarding_completed = true. If anything fails, nothing is marked complete
 * (and the database refuses a "complete" row that is missing a required field anyway).
 */
export async function completeOnboarding(
  supabase: SupabaseClient,
  userId: string,
  data: OnboardingData,
  resume: ResumeFile,
  pendingFile: File | null,
  previous: ResumeFile | null,
): Promise<SaveResult> {
  if (pendingFile) {
    const uploaded = await uploadResumeFile(supabase, userId, pendingFile, resume.kind);
    if (!uploaded.ok) return uploaded;
  }
  const saved = await upsertProfile(supabase, userId, {
    ...profileFields(data.profile, normalizeUrl),
    ...preferenceFields(data.preferences),
    ...resumeFields(userId, resume),
    onboarding_completed: true,
  });
  if (!saved.ok) return saved;
  if (pendingFile) await removeReplacedResume(supabase, userId, previous, resume);
  return { ok: true };
}
