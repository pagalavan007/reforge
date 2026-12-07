import type { SupabaseClient } from "@supabase/supabase-js";
import type {
  CompanyStage,
  DirectoryFailureReason,
  DirectoryFilterOptions,
  DirectoryFounder,
  DirectoryFounderCardFilters,
  DirectoryFounderCardPage,
  DirectoryFounderFilters,
  DirectoryFounderInput,
  DirectoryFounderWithStartups,
  DirectoryLinkInput,
  DirectoryPage,
  DirectoryResult,
  DirectoryStartup,
  DirectoryStartupFilters,
  DirectoryStartupFounderLink,
  DirectoryStartupInput,
  DirectoryStartupWithFounders,
  DirectoryWriteOutcome,
  DuplicateCandidate,
  VerificationStatus,
} from "../../types/directory";

export type ValidationResult<T> = { ok: true; value: T } | { ok: false; errors: string[] };
export type ValidateOptions = { partial?: boolean; now?: number };
export type WriteOptions = { allowSameName?: boolean; now?: number };

export const DIRECTORY_TABLES: { startups: string; founders: string; links: string };
export const DIRECTORY_VIEWS: { founderCards: string };
export const DISCOVERY_FILTER_OPTIONS_FUNCTION: string;
export const VERIFICATION_STATUSES: readonly VerificationStatus[];
export const COMPANY_STAGES: readonly CompanyStage[];
export const DEFAULT_LIMIT: number;
export const MAX_LIMIT: number;

export function normalizeNameKey(value: unknown): string;
export function websiteDomain(url: unknown): string | null;
export function linkedinKey(url: unknown): string | null;
export function classifyDirectoryError(error: unknown): DirectoryFailureReason;
export function escapeLike(value: string): string;
export function verifiedEvidenceProblem(record: {
  verification_status?: string;
  last_verified_at?: string | null;
  source_urls?: string[];
}): string | null;

export function validateStartupInput(input: unknown, options?: ValidateOptions): ValidationResult<Partial<DirectoryStartupInput>>;
export function validateFounderInput(input: unknown, options?: ValidateOptions): ValidationResult<Partial<DirectoryFounderInput>>;
export function validateLinkInput(input: unknown, options?: ValidateOptions): ValidationResult<Partial<DirectoryLinkInput>>;

export function listStartups(
  supabase: SupabaseClient,
  filters?: DirectoryStartupFilters,
): Promise<DirectoryResult<DirectoryPage<DirectoryStartup>>>;
export function listFounders(
  supabase: SupabaseClient,
  filters?: DirectoryFounderFilters,
): Promise<DirectoryResult<DirectoryPage<DirectoryFounder>>>;
export function getStartupBySlug(supabase: SupabaseClient, slug: string): Promise<DirectoryResult<DirectoryStartupWithFounders | null>>;
export function getFounderBySlug(supabase: SupabaseClient, slug: string): Promise<DirectoryResult<DirectoryFounderWithStartups | null>>;

export function buildPrefixTsQuery(search: unknown, operator?: "and" | "or", maxTerms?: number): string | null;
export function listFounderCards(
  supabase: SupabaseClient,
  filters?: DirectoryFounderCardFilters,
): Promise<DirectoryResult<DirectoryFounderCardPage>>;
export function shapeFilterOptions(rows: unknown): DirectoryFilterOptions;
export function listDiscoveryFilterOptions(supabase: SupabaseClient): Promise<DirectoryResult<DirectoryFilterOptions>>;

export function findStartupDuplicates(
  supabase: SupabaseClient,
  input: Partial<DirectoryStartupInput>,
): Promise<DirectoryResult<DuplicateCandidate<DirectoryStartup>[]>>;
export function findFounderDuplicates(
  supabase: SupabaseClient,
  input: Partial<DirectoryFounderInput>,
): Promise<DirectoryResult<DuplicateCandidate<DirectoryFounder>[]>>;

export function buildSafePatch<T extends Record<string, unknown>>(
  existing: T,
  incoming: Record<string, unknown>,
  options: { scalarFields: string[]; listFields?: string[]; hasFieldSources?: boolean },
): { patch: Record<string, unknown>; merged: T };

export function upsertStartup(
  supabase: SupabaseClient,
  input: DirectoryStartupInput,
  options?: WriteOptions,
): Promise<DirectoryResult<DirectoryWriteOutcome<DirectoryStartup>>>;
export function upsertFounder(
  supabase: SupabaseClient,
  input: DirectoryFounderInput,
  options?: WriteOptions,
): Promise<DirectoryResult<DirectoryWriteOutcome<DirectoryFounder>>>;
export function linkFounderToStartup(
  supabase: SupabaseClient,
  input: DirectoryLinkInput,
  options?: Pick<WriteOptions, "now">,
): Promise<DirectoryResult<DirectoryWriteOutcome<DirectoryStartupFounderLink>>>;
