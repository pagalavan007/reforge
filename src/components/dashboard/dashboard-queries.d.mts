import type { SupabaseClient } from "@supabase/supabase-js";

export type DashboardSchema = {
  outreach: {
    table: string;
    userColumn: string;
    idColumn: string;
    statusColumn: string;
    founderNameColumn: string;
    subjectColumn: string;
    dateColumn: string;
    draftedStatuses: string[];
    sentAtColumn: string;
    repliedStatuses: string[];
    followUpDateColumn: string;
  };
  saved: { table: string; userColumn: string };
  discovered: { table: string; userColumn: string; statusColumn: string; statuses: string[] };
};

export type QueryFailure = "session" | "unavailable" | "error";
export type CountResult = { state: "ok"; value: number } | { state: QueryFailure };
export type StatsResult = { drafted: CountResult; sent: CountResult; replies: CountResult; followUpsDue: CountResult; savedFounders: CountResult; discoveredFounderEmails: CountResult };

export type OutreachRow = {
  id: string;
  founderName: string | null;
  subject: string | null;
  status: "drafted" | "approved" | "sent" | "replied" | "follow_up" | "closed" | "other";
  /** ISO timestamp, or null when the record has no usable date. */
  occurredAt: string | null;
};
export type RecentResult = { state: "ok"; items: OutreachRow[] } | { state: QueryFailure };

export const DASHBOARD_SCHEMA: DashboardSchema;
export const RECENT_OUTREACH_LIMIT: number;
export function classifySupabaseError(error: unknown): QueryFailure;
export function normalizeStatus(raw: unknown, schema?: DashboardSchema): OutreachRow["status"];
export function fetchDashboardStats(supabase: SupabaseClient, userId: string, schema?: DashboardSchema): Promise<StatsResult>;
export function fetchRecentOutreach(
  supabase: SupabaseClient,
  userId: string,
  schema?: DashboardSchema,
  limit?: number,
): Promise<RecentResult>;
