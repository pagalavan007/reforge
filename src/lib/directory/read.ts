import { createClient } from "@/lib/supabase/server";
import type {
  DirectoryFilterOptions,
  DirectoryFounder,
  DirectoryFounderCardFilters,
  DirectoryFounderCardPage,
  DirectoryFounderFilters,
  DirectoryFounderWithStartups,
  DirectoryPage,
  DirectoryResult,
  DirectoryStartup,
  DirectoryStartupFilters,
  DirectoryStartupWithFounders,
} from "@/types/directory";
import {
  getFounderBySlug,
  getStartupBySlug,
  listDiscoveryFilterOptions,
  listFounderCards,
  listFounders,
  listStartups,
} from "./directory-core.mjs";

/**
 * Read-only directory access for Server Components, Server Actions and Route Handlers.
 *
 * Every call runs as the signed-in person (their session and the public anon/publishable key), so Row
 * Level Security decides what comes back: signed-in people can read the directory, signed-out visitors
 * get a "session" failure. Nothing here can write, and nothing here uses a service-role key.
 */

export async function searchDirectoryStartups(
  filters: DirectoryStartupFilters = {},
): Promise<DirectoryResult<DirectoryPage<DirectoryStartup>>> {
  return listStartups(await createClient(), filters);
}

export async function searchDirectoryFounders(
  filters: DirectoryFounderFilters = {},
): Promise<DirectoryResult<DirectoryPage<DirectoryFounder>>> {
  return listFounders(await createClient(), filters);
}

/** A startup and its founders (with each person's role there). `data` is null when the slug does not exist. */
export async function getDirectoryStartup(slug: string): Promise<DirectoryResult<DirectoryStartupWithFounders | null>> {
  return getStartupBySlug(await createClient(), slug);
}

/** A founder and every startup they are linked to. `data` is null when the slug does not exist. */
export async function getDirectoryFounder(slug: string): Promise<DirectoryResult<DirectoryFounderWithStartups | null>> {
  return getFounderBySlug(await createClient(), slug);
}

/**
 * One page of founder cards (a founder at a startup) for /discover: search and the industry, state, city and
 * stage filters combine with AND, ordered alphabetically (no ranking). Runs as the signed-in person.
 */
export async function searchDirectoryFounderCards(
  filters: DirectoryFounderCardFilters = {},
): Promise<DirectoryResult<DirectoryFounderCardPage>> {
  return listFounderCards(await createClient(), filters);
}

/** The industry, state, city and stage values that can return founders, for the /discover filters. */
export async function getDirectoryFilterOptions(): Promise<DirectoryResult<DirectoryFilterOptions>> {
  return listDiscoveryFilterOptions(await createClient());
}
