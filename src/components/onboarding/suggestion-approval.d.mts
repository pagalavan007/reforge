import type { ProfileData } from "./onboarding-data";
import type { ResumeSuggestions } from "./resume-extractor.mjs";

export type SuggestionListKey = "skills" | "interests" | "projects" | "workExperience";

export type SuggestionListCount = {
  current: number;
  proposed: number;
  merged: number;
  maxItems: number;
  maxItemLength: number;
  longestItem: number;
};

export type SuggestionValidationResult = {
  valid: boolean;
  patch: Partial<ProfileData>;
  errors: Partial<Record<keyof ProfileData, string>>;
  listCounts: Partial<Record<SuggestionListKey, SuggestionListCount>>;
};

export const SUGGESTION_LIST_LIMITS: Record<
  SuggestionListKey,
  { maxItems: number; maxItemLength: number; label: string; newlineOnly: boolean }
> = {
  skills: { maxItems: 20, maxItemLength: 40, label: "Technical skills", newlineOnly: false },
  interests: { maxItems: 10, maxItemLength: 40, label: "Areas of interest", newlineOnly: false },
  projects: { maxItems: 10, maxItemLength: 240, label: "Projects", newlineOnly: true },
  workExperience: { maxItems: 10, maxItemLength: 240, label: "Work experience and internships", newlineOnly: true },
};

export function parseSuggestionList(target: SuggestionListKey, raw: string): string[];

export function validateApprovedSuggestions(
  profile: ProfileData,
  suggestions: ResumeSuggestions,
  edits: Record<string, string>,
  approved: Record<string, boolean>,
): SuggestionValidationResult;

export function buildApprovedProfilePatch(
  profile: ProfileData,
  suggestions: ResumeSuggestions,
  edits: Record<string, string>,
  approved: Record<string, boolean>,
): Partial<ProfileData>;
