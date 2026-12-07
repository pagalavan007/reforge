"use server";

import { createClient } from "@/lib/supabase/server";
import { canTransitionOutreach, normalizeFollowUpDate, OUTREACH_STATUSES } from "@/lib/outreach-tracker/workflow.mjs";

export type OutreachStatus = "draft" | "approved" | "sent" | "replied" | "follow_up" | "closed";
export type OutreachRow = {
  id: string; user_id: string; draft_id: string | null; founder_id: string | null; startup_id: string | null;
  founder_name: string | null; founder_role: string | null; startup_name: string | null; startup_industry: string | null;
  recipient_email: string; subject: string; body: string; status: OutreachStatus; sent_at: string | null;
  replied_at: string | null; next_follow_up_at: string | null; created_at: string; updated_at: string;
};
export type OutreachActivity = { id: string; activity_type: string; from_status: string | null; to_status: string | null; note: string | null; created_at: string };
const SELECT = "id,user_id,draft_id,founder_id,startup_id,founder_name,founder_role,startup_name,startup_industry,recipient_email,subject,body,status,sent_at,replied_at,next_follow_up_at,created_at,updated_at";
const STATUSES: OutreachStatus[] = [...OUTREACH_STATUSES];

async function getSession() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  return { supabase, userId: typeof data?.claims?.sub === "string" ? data.claims.sub : "" };
}

export async function loadTrackerStats() {
  const { supabase, userId } = await getSession();
  if (!userId) return { ok: false as const, kind: "session" };
  const count = (status?: OutreachStatus, due = false, sent = false) => {
    let query = supabase.from("outreach_records").select("id", { count: "exact", head: true }).eq("user_id", userId);
    if (status) query = query.eq("status", status);
    if (due) query = query.lte("next_follow_up_at", new Date().toISOString()).not("next_follow_up_at", "is", null);
    if (sent) query = query.not("sent_at", "is", null);
    return query;
  };
  try {
    const results = await Promise.all([count(), count("draft"), count(undefined, false, true), count("replied"), count("follow_up", true)]);
    if (results.some((result) => result.error || typeof result.count !== "number" || result.count < 0)) {
      return { ok: false as const, kind: "error" };
    }
    const [total, drafts, sent, replies, followUpsDue] = results.map((result) => result.count as number);
    return { ok: true as const, stats: { total, drafts, sent, replies, followUpsDue } };
  } catch {
    return { ok: false as const, kind: "error" };
  }
}

export async function loadOutreachPage(options: { offset?: number; search?: string; status?: string; sort?: string; due?: string; localDate?: string } = {}) {
  const { supabase, userId } = await getSession();
  if (!userId) return { ok: false as const, kind: "session", items: [], hasMore: false };
  const offset = Number.isInteger(options.offset) ? Math.max(0, Math.min(1000000, options.offset ?? 0)) : 0;
  const search = typeof options.search === "string" ? options.search.trim().slice(0, 100).replace(/[,%()\\]/g, " ").replace(/\s+/g, " ") : "";
  const status = STATUSES.includes(options.status as OutreachStatus) ? options.status as OutreachStatus : "";
  const sort = options.sort === "created_at" ? "created_at" : "updated_at";
  const due = options.due === "today" || options.due === "overdue" ? options.due : "";
  const day = typeof options.localDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(options.localDate) ? options.localDate : "";
  let query = supabase.from("outreach_records").select(SELECT).eq("user_id", userId).order(sort, { ascending: false }).order("id", { ascending: false }).range(offset, offset + 25);
  if (status) query = query.eq("status", status);
  if (search) query = query.or(`founder_name.ilike.%${search}%,startup_name.ilike.%${search}%,subject.ilike.%${search}%`);
  if (due && day) {
    const start = `${day}T00:00:00.000Z`;
    if (due === "today") query = query.gte("next_follow_up_at", start).lt("next_follow_up_at", new Date(Date.parse(start) + 86400000).toISOString());
    else query = query.lt("next_follow_up_at", start).not("next_follow_up_at", "is", null);
  }
  try {
    const { data, error } = await query;
    if (error || !Array.isArray(data)) return { ok: false as const, kind: "error", items: [], hasMore: false };
    const rows = data as OutreachRow[];
    return { ok: true as const, items: rows.slice(0, 25), hasMore: rows.length > 25 };
  } catch {
    return { ok: false as const, kind: "error", items: [], hasMore: false };
  }
}

export async function loadOutreachDetail(id: string) {
  const { supabase, userId } = await getSession();
  if (!userId || typeof id !== "string" || id.length > 80) return { ok: false as const, kind: "not_found" };
  try {
    const { data: record, error } = await supabase.from("outreach_records").select(SELECT).eq("user_id", userId).eq("id", id).maybeSingle();
    if (error) return { ok: false as const, kind: "error" };
    if (!record) return { ok: false as const, kind: "not_found" };
    const { data: activities, error: activityError } = await supabase.from("outreach_activities").select("id,activity_type,from_status,to_status,note,created_at").eq("user_id", userId).eq("outreach_id", id).order("created_at", { ascending: false }).limit(100);
    if (activityError || !Array.isArray(activities)) return { ok: false as const, kind: "error" };
    return { ok: true as const, record: record as OutreachRow, activities: activities as OutreachActivity[] };
  } catch {
    return { ok: false as const, kind: "error" };
  }
}

export async function addApprovedDraftToTracker(draftId: string) {
  const { supabase, userId } = await getSession();
  if (!userId) return { ok: false as const, kind: "session" };
  if (typeof draftId !== "string" || draftId.length > 80) return { ok: false as const, kind: "invalid" };
  const { data: existing } = await supabase.from("outreach_records").select(SELECT).eq("user_id", userId).eq("draft_id", draftId).maybeSingle();
  if (existing) return { ok: true as const, already: true, record: existing as OutreachRow };
  const { data: draft, error: draftError } = await supabase.from("outreach_emails").select("id,status").eq("user_id", userId).eq("id", draftId).maybeSingle();
  if (draftError || !draft) return { ok: false as const, kind: "not_found" };
  if (draft.status !== "approved") return { ok: false as const, kind: "not_approved" };
  const { data, error } = await supabase.from("outreach_records").insert({ user_id: userId, draft_id: draftId, status: "approved" }).select(SELECT).single();
  if (error) {
    const { data: raced } = await supabase.from("outreach_records").select(SELECT).eq("user_id", userId).eq("draft_id", draftId).maybeSingle();
    if (raced) return { ok: true as const, already: true, record: raced as OutreachRow };
    return { ok: false as const, kind: "error" };
  }
  return { ok: true as const, already: false, record: data as OutreachRow };
}

export async function updateOutreachRecord(id: string, status: OutreachStatus, followUpDate: string | null) {
  const { supabase, userId } = await getSession();
  if (!userId) return { ok: false as const, kind: "session" };
  if (typeof id !== "string" || !STATUSES.includes(status)) return { ok: false as const, kind: "invalid" };
  const followUp = normalizeFollowUpDate(followUpDate);
  if (!followUp.valid) return { ok: false as const, kind: "invalid" };
  const { data: current, error: currentError } = await supabase.from("outreach_records").select("status").eq("user_id", userId).eq("id", id).maybeSingle();
  if (currentError || !current || !STATUSES.includes(current.status as OutreachStatus)) return { ok: false as const, kind: "not_found" };
  if (!canTransitionOutreach(current.status as OutreachStatus, status)) return { ok: false as const, kind: "transition" };
  const { data, error } = await supabase.from("outreach_records").update({ status, next_follow_up_at: followUp.value }).eq("user_id", userId).eq("id", id).eq("status", current.status).select(SELECT).maybeSingle();
  if (error || !data) return { ok: false as const, kind: "transition" };
  return { ok: true as const, record: data as OutreachRow };
}

export async function addOutreachNote(id: string, noteText: string) {
  const { supabase, userId } = await getSession();
  if (!userId) return { ok: false as const, kind: "session" };
  const note = typeof noteText === "string" ? noteText.trim().slice(0, 2000) : "";
  if (!note || typeof id !== "string") return { ok: false as const, kind: "invalid" };
  const { error } = await supabase.from("outreach_activities").insert({ outreach_id: id, user_id: userId, activity_type: "note", note });
  return error ? { ok: false as const, kind: "error" } : { ok: true as const };
}
