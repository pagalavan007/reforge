/**
 * Dashboard queries (Set 6C). Pure JavaScript with the Supabase client passed in, so it runs on the
 * server with the signed-in person's session and can be unit-tested with a fake client.
 *
 * SECURITY
 *  - Every query runs as the signed-in person (their session, anon key). Nothing here uses a service-role key.
 *  - Every query ALSO filters on the owner column explicitly. Row Level Security is the real guarantee;
 *    the filter is defence in depth and keeps counts correct if a policy is ever too broad.
 *
 * SCHEMA
 *  Profiles and the private `resumes` bucket are defined by Sets 5B and 5C. The founder and outreach
 *  table names here describe the dashboard contract; tracked outreach is backed by the Set 9A
 *  `outreach_records` migration. If a table or column is missing, the query reports "unavailable" and
 *  never substitutes a made-up number.
 */

export const DASHBOARD_SCHEMA = {
  /** One row per tracked outreach. Counts reflect explicit tracker events, never generated drafts as sent. */
  outreach: {
    table: "outreach_records",
    userColumn: "user_id",
    idColumn: "id",
    statusColumn: "status",
    founderNameColumn: "founder_name",
    subjectColumn: "subject",
    dateColumn: "updated_at",
    draftedStatuses: ["draft"],
    sentAtColumn: "sent_at",
    repliedStatuses: ["replied"],
    followUpDateColumn: "next_follow_up_at",
  },
  saved: { table: "saved_directory_founders", userColumn: "user_id" },
  discovered: { table: "founder_email_contacts", userColumn: "user_id", statusColumn: "status", statuses: ["DISCOVERED"] },
};

export const RECENT_OUTREACH_LIMIT = 5;

/* ------------------------------------------------------------------ errors */

/**
 * Sorts a Supabase error into what the dashboard should do about it:
 *  "session"     the sign-in is no longer valid: send the person to sign in again
 *  "unavailable" the table or column does not exist yet: show an unavailable state
 *  "error"       anything else: show a calm error with a retry
 */
export function classifySupabaseError(error) {
  const e = typeof error === "object" && error !== null ? error : {};
  const text = String(e.message ?? "").toLowerCase();
  const code = String(e.code ?? "");
  const status = Number(e.status ?? e.statusCode ?? 0);

  if (code === "PGRST301" || code === "PGRST303" || status === 401 || text.includes("jwt expired") || text.includes("invalid jwt")) {
    return "session";
  }
  if (
    code === "42P01" || // undefined_table
    code === "42703" || // undefined_column
    code === "PGRST205" || // table not found in schema cache
    code === "PGRST204" || // column not found in schema cache
    code === "PGRST200" || // relationship not found
    (text.includes("relation") && text.includes("does not exist")) ||
    (text.includes("column") && text.includes("does not exist")) ||
    (text.includes("could not find") && (text.includes("table") || text.includes("column")))
  ) {
    return "unavailable";
  }
  return "error";
}

/* ------------------------------------------------------------------ status */

/** Maps a stored status string onto the labels the dashboard shows. */
export function normalizeStatus(raw, schema = DASHBOARD_SCHEMA) {
  const value = typeof raw === "string" ? raw.trim().toLowerCase() : "";
  if (schema.outreach.repliedStatuses.includes(value)) return "replied";
  if (value === "draft" || value === "drafted") return "drafted";
  if (value === "approved") return "approved";
  if (value === "follow_up") return "follow_up";
  if (value === "closed") return "closed";
  if (value === "sent") return "sent";
  return "other";
}

/* ------------------------------------------------------------------- stats */

async function countRows(supabase, table, userColumn, userId, statusColumn, statuses, notNullColumn, dueColumn) {
  try {
    let query = supabase.from(table).select("*", { count: "exact", head: true }).eq(userColumn, userId);
    if (statusColumn && statuses) query = query.in(statusColumn, statuses);
    if (notNullColumn) query = query.not(notNullColumn, "is", null);
    if (dueColumn) query = query.lte(dueColumn, new Date().toISOString()).not(dueColumn, "is", null);
    const { count, error } = await query;
    if (error) return { state: classifySupabaseError(error) };
    if (typeof count !== "number" || count < 0) return { state: "error" };
    return { state: "ok", value: count };
  } catch {
    return { state: "error" };
  }
}

/**
 * Three head-only outreach count queries, run in parallel. No rows are transferred.
 * Returns { drafted, sent, replies }, each { state: "ok", value } or { state: "unavailable" | "session" | "error" }.
 */
export async function fetchDashboardStats(supabase, userId, schema = DASHBOARD_SCHEMA) {
  const o = schema.outreach;
  const [drafted, sent, replies, followUpsDue, savedFounders, discoveredFounderEmails] = await Promise.all([
    countRows(supabase, o.table, o.userColumn, userId, o.statusColumn, o.draftedStatuses),
    countRows(supabase, o.table, o.userColumn, userId, undefined, undefined, o.sentAtColumn),
    countRows(supabase, o.table, o.userColumn, userId, o.statusColumn, o.repliedStatuses),
    countRows(supabase, o.table, o.userColumn, userId, undefined, undefined, undefined, o.followUpDateColumn),
    countRows(supabase, schema.saved.table, schema.saved.userColumn, userId),
    countRows(supabase, schema.discovered.table, schema.discovered.userColumn, userId, schema.discovered.statusColumn, schema.discovered.statuses),
  ]);
  return { drafted, sent, replies, followUpsDue, savedFounders, discoveredFounderEmails };
}

/* ----------------------------------------------------------- recent outreach */

function textOrNull(value) {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function isoOrNull(value) {
  if (typeof value !== "string") return null;
  const time = Date.parse(value);
  return Number.isNaN(time) ? null : new Date(time).toISOString();
}

/** The newest few emails for this person. Returns { state: "ok", items } or { state: "unavailable" | "session" | "error" }. */
export async function fetchRecentOutreach(supabase, userId, schema = DASHBOARD_SCHEMA, limit = RECENT_OUTREACH_LIMIT) {
  const o = schema.outreach;
  try {
    const { data, error } = await supabase
      .from(o.table)
      .select([o.idColumn, o.founderNameColumn, o.subjectColumn, o.statusColumn, o.dateColumn].join(", "))
      .eq(o.userColumn, userId)
      .order(o.dateColumn, { ascending: false })
      .limit(limit);
    if (error) return { state: classifySupabaseError(error) };
    const rows = Array.isArray(data) ? data : [];
    const items = rows.map((row, index) => ({
      id: String(row?.[o.idColumn] ?? `row-${index}`),
      founderName: textOrNull(row?.[o.founderNameColumn]),
      subject: textOrNull(row?.[o.subjectColumn]),
      status: normalizeStatus(row?.[o.statusColumn], schema),
      occurredAt: isoOrNull(row?.[o.dateColumn]),
    }));
    return { state: "ok", items };
  } catch {
    return { state: "error" };
  }
}
