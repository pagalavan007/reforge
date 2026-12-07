import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type {
  DirectoryFounder,
  DirectoryFounderInput,
  DirectoryLinkInput,
  DirectoryResult,
  DirectoryStartup,
  DirectoryStartupFounderLink,
  DirectoryStartupInput,
  DirectoryWriteOutcome,
} from "@/types/directory";
import { linkFounderToStartup, upsertFounder, upsertStartup, type WriteOptions } from "./directory-core.mjs";

/**
 * Controlled writer for the directory. SERVER-SIDE ONLY.
 *
 * It uses the Supabase service-role key, which bypasses Row Level Security. That key must:
 *  - live only in a server environment variable named SUPABASE_SERVICE_ROLE_KEY (never NEXT_PUBLIC_*,
 *    so Next.js never inlines it into browser code),
 *  - never be read or logged anywhere else, and
 *  - never be imported from a Client Component ("use client") or a file a Client Component imports.
 * tests/directory-core.test.mjs scans src/ and fails if any of those rules is broken.
 *
 * Call these from a server-only process: a script, a Route Handler behind its own admin check, or a
 * Server Action that verifies the caller first. Ordinary signed-in users have no write access to the
 * directory tables, so this module is the only way the dataset changes at runtime.
 */

function createAdminClient(): SupabaseClient {
  if (typeof window !== "undefined") {
    throw new Error("The directory admin client must never run in the browser.");
  }
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    throw new Error(
      "Directory admin writes need NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in the server environment. Do not prefix the service key with NEXT_PUBLIC_.",
    );
  }
  return createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
}

/** Creates or safely updates a startup (keyed by slug). Refuses likely duplicates and never blanks existing data. */
export async function adminUpsertStartup(
  input: DirectoryStartupInput,
  options?: WriteOptions,
): Promise<DirectoryResult<DirectoryWriteOutcome<DirectoryStartup>>> {
  return upsertStartup(createAdminClient(), input, options);
}

/** Creates or safely updates a founder (keyed by slug). Refuses a duplicate LinkedIn profile. */
export async function adminUpsertFounder(
  input: DirectoryFounderInput,
  options?: WriteOptions,
): Promise<DirectoryResult<DirectoryWriteOutcome<DirectoryFounder>>> {
  return upsertFounder(createAdminClient(), input, options);
}

/** Links a founder to a startup (both by slug) with their role there. */
export async function adminLinkFounderToStartup(
  input: DirectoryLinkInput,
): Promise<DirectoryResult<DirectoryWriteOutcome<DirectoryStartupFounderLink>>> {
  return linkFounderToStartup(createAdminClient(), input);
}
