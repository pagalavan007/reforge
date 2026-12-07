export type MatchFactorId = "skill" | "industry" | "education" | "project" | "location";

export type MatchWeights = Record<MatchFactorId, number>;

export type MatchBackground = {
  skills?: readonly string[] | null;
  interests?: readonly string[] | null;
  domains?: readonly string[] | null;
  projects?: readonly string[] | null;
  workExperience?: readonly string[] | null;
  experience?: string | null;
  college?: string | null;
  degree?: string | null;
  branch?: string | null;
  goals?: string | null;
  stages?: readonly string[] | null;
  preferredLocations?: readonly string[] | null;
};

export type MatchCandidate = {
  founder_id: string;
  startup_id: string;
  founder_slug?: string | null;
  full_name?: string | null;
  startup_name?: string | null;
  role?: string | null;
  founder_bio?: string | null;
  bio?: string | null;
  startup_description?: string | null;
  industry?: string | null;
  sub_industry?: string | null;
  startup_city?: string | null;
  startup_state?: string | null;
  founder_city?: string | null;
  founder_state?: string | null;
  stage?: string | null;
  startup_verification_status?: "unverified" | "verified" | "needs_review" | null;
  founder_verification_status?: "unverified" | "verified" | "needs_review" | null;
  link_verification_status?: "unverified" | "verified" | "needs_review" | null;
};

export type MatchOverlap = {
  text: string;
  matchedText: string;
  sourceId: string;
  sourceLabel: string;
};

export type MatchFactor = {
  id: MatchFactorId;
  label: string;
  weight: number;
  status: "overlap" | "none" | "unavailable";
  reason: "not_on_profile" | "not_on_record" | null;
  score: number | null;
  overlaps: MatchOverlap[];
  note: string | null;
};

export type MatchTier = "strong" | "partial" | "insufficient";
export type MatchConfidence = "low" | "medium" | "high";

export type FounderMatch = {
  founderId: string;
  startupId: string;
  founderSlug: string;
  fullName: string;
  startupName: string;
  score: number | null;
  tier: MatchTier;
  confidence: MatchConfidence;
  overlapCount: number;
  scoredWeight: number;
  totalWeight: number;
  factors: MatchFactor[];
  strongest: string[];
  gaps: string[];
  contextNotes: string[];
  limitedOverlap: boolean;
};

export type MatchOptions = {
  weights?: Partial<MatchWeights>;
  projectsUnavailable?: boolean;
  /** True when the biography read failed, so a missing bio is not described as absent from the directory. */
  biographyUnread?: boolean;
};

export const DEFAULT_MATCH_WEIGHTS: MatchWeights;
export const FACTOR_ORDER: readonly MatchFactorId[];
export const STRONG_MIN_SCORE: number;
export const STRONG_MIN_FACTORS: number;
export const STRONG_MIN_WEIGHT: number;
export const TERM_ALIASES: Readonly<Record<string, readonly string[]>>;

export type CleanBackground = {
  skills: string[];
  interests: string[];
  domains: string[];
  projects: string[];
  workExperience: string[];
  experience: string;
  college: string;
  degree: string;
  branch: string;
  goals: string;
  stages: string[];
  preferredLocations: string[];
};

export function normalize(value: unknown): string;
export function matchPhrase(raw: unknown, haystack: unknown, options?: { allowAlias?: boolean }): string | null;
export function sanitizeBackground(input: MatchBackground | null | undefined): CleanBackground;
export function backgroundFromSaved(saved: {
  data?: {
    profile?: MatchBackground & { contactEmail?: string; phoneNumber?: string };
    preferences?: { domains?: string[]; goals?: string; stages?: string[]; locations?: string[] };
  };
  preferredLocations?: string[];
} | null | undefined): CleanBackground;
export function profileReadiness(background: MatchBackground | null | undefined): {
  ready: boolean;
  present: string[];
  missing: string[];
  background: CleanBackground;
};
export function profileDirectorySearchTerms(background: MatchBackground | null | undefined, limit?: number): string[];
export function scoreFounder(background: MatchBackground | null | undefined, card: MatchCandidate | null | undefined, options?: MatchOptions): FounderMatch;
export function compareMatches(a: FounderMatch, b: FounderMatch): number;
export function rankFounderCards(background: MatchBackground | null | undefined, cards: readonly MatchCandidate[] | null | undefined, options?: MatchOptions): FounderMatch[];
export function recommendFounders(ranked: readonly FounderMatch[] | null | undefined, limit?: number): FounderMatch[];
export function exploreFounderAlternatives(ranked: readonly FounderMatch[] | null | undefined, limit?: number): FounderMatch[];
export function tierLabel(match: FounderMatch | null | undefined): string;
export function matchKey(match: FounderMatch): string;
