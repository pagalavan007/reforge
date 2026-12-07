export type EmailPurpose = "internship" | "job" | "collaboration" | "introduction";
export type EmailTone = "professional" | "friendly" | "concise" | "confident" | "formal" | "conversational";
export type EmailLength = "short" | "standard" | "detailed";
export type EmailGenerationOperation = "generate" | "improve_selection" | "shorten" | "expand" | "subject_lines" | "change_tone" | "rewrite";
export type EmailGenerationInput = {
  operation?: EmailGenerationOperation; purpose?: EmailPurpose; tone?: EmailTone; length?: EmailLength;
  founderSlug?: string; startupSlug?: string; currentBody?: string; selectedText?: string;
};
export type NormalizedGenerationInput = Required<EmailGenerationInput>;
export type GenerationProfile = {
  name: string; skills: string[]; projects: string[]; workExperience: string[]; education: string;
  experience: string; interests: string[]; goals: string;
};
export type GenerationFounderContext = {
  founderName: string; role: string; bio: string; startupName: string; industry: string; description: string;
  verifiedFounder: boolean; verifiedStartup: boolean; verifiedLink: boolean;
  matchingSkills: string[]; matchingInterests: string[]; matchingProjects: string[];
};
export const EMAIL_PURPOSES: readonly EmailPurpose[];
export const EMAIL_TONES: readonly EmailTone[];
export const EMAIL_LENGTHS: readonly EmailLength[];
export const EMAIL_OPERATIONS: readonly EmailGenerationOperation[];
export const MAX_GENERATION_TEXT: number;
export function normalizeGenerationInput(input?: unknown): NormalizedGenerationInput;
export function validateGenerationInput(input?: unknown):
  | { valid: true; errors: Record<string, string>; input: NormalizedGenerationInput }
  | { valid: false; errors: Record<string, string>; input: NormalizedGenerationInput };
export function sanitizeUserBackground(input?: unknown): GenerationProfile;
export function sanitizeFounderContext(input?: unknown): GenerationFounderContext;
export function buildSubjectLines(input: unknown, context: GenerationFounderContext): string[];
export type EmailGenerationResult =
  | { ok: true; operation: EmailGenerationOperation; body?: string; text?: string; subjectLines?: string[]; warnings: string[]; provider: string }
  | { ok: false; error: string; code: string };
export function generateEmail(input: unknown, profile?: unknown, context?: unknown): EmailGenerationResult;
export function resolveEmailGenerationProvider(configured?: string, environment?: Record<string, string | undefined>):
  | { ok: true; name: "local" | "openai" }
  | { ok: false; code: "provider_key_missing" | "provider_unavailable"; message: string };
