import type { CompanyStage, DirectoryFounderCardFilters } from "../../types/directory";

export type DiscoverParams = {
  q: string;
  industry: string;
  state: string;
  city: string;
  stage: CompanyStage | "";
  /** "relevance" ranks the current filters against the signed-in profile. Empty keeps directory order. */
  sort: "" | "relevance";
  /** Recommendations are the initial view; browse opens the full, paginated directory. */
  mode: "recommendations" | "browse";
  page: number;
};

export type RawSearchParams = Record<string, string | string[] | undefined>;

export const DISCOVER_PATH: string;
export const DISCOVER_PAGE_SIZE: number;

export function parseDiscoverParams(raw?: RawSearchParams | URLSearchParams | null): DiscoverParams;
export function hasActiveFilters(params: DiscoverParams): boolean;
export function discoverQueryString(params: DiscoverParams, overrides?: Partial<DiscoverParams>): string;
export function discoverHref(params: DiscoverParams, overrides?: Partial<DiscoverParams>): string;
export function founderHref(slug: string, params: DiscoverParams): string;
export function toCardFilters(params: DiscoverParams): DirectoryFounderCardFilters;
export function pageWindow(
  page: number,
  total: number | null,
  size?: number,
): { from: number; to: number; totalPages: number | null };
