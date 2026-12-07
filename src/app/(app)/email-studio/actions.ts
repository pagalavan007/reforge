"use server";

import { createClient } from "@/lib/supabase/server";
import { cleanDraft, EMAIL_DRAFT_SELECT, validateDraft, validateStatusTransition, type EmailDraftInput, type EmailDraftStatus } from "@/lib/email-drafts/email-drafts.mjs";

type Checklist = { recipient: boolean; facts: boolean; reviewed: boolean };

async function session() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = typeof data?.claims?.sub === "string" ? data.claims.sub : "";
  return { supabase, userId };
}

export async function saveManagedDraft(input: EmailDraftInput, draftId: string | null, checklist: Checklist) {
  const { supabase, userId } = await session();
  if (!userId) return { ok: false as const, kind: "session" };
  const draft = cleanDraft(input);
  let previous: Record<string, unknown> | null = null;
  if (draftId) {
    const { data, error } = await supabase.from("outreach_emails").select(EMAIL_DRAFT_SELECT).eq("id", draftId).eq("user_id", userId).maybeSingle();
    if (error || !data) return { ok: false as const, kind: "not_found" };
    previous = data;
    const transition = validateStatusTransition(String(data.status) as EmailDraftStatus, draft.status, checklist);
    if (!transition.valid) return { ok: false as const, kind: "transition", message: transition.error };
    const edited = ["recipient_email", "subject", "body", "founder_id", "startup_id", "founder_name", "founder_role", "startup_name", "startup_industry"].some((key) => (data as Record<string, unknown>)[key] !== (draft as Record<string, unknown>)[key]);
    if (data.status === "approved" && edited && draft.status !== "draft") return { ok: false as const, kind: "transition", message: "Return this approved email to Draft before editing it." };
  } else if (draft.status !== "draft") return { ok: false as const, kind: "transition", message: "New emails must begin as Draft." };
  const checked = validateDraft(draft);
  if (!checked.valid) return { ok: false as const, kind: "invalid", errors: checked.errors };
  if (draft.status === "approved" && !(checklist?.recipient && checklist?.facts && checklist?.reviewed)) return { ok: false as const, kind: "checklist", message: "Complete the review checklist before approval." };
  const now = new Date().toISOString();
  const values = { ...checked.draft, personalization_evidence: draft.personalization_evidence, review_checklist: checklist ?? {}, updated_at: now,
    ready_for_review_at: draft.status === "ready_for_review" ? previous?.ready_for_review_at ?? now : null,
    approved_at: draft.status === "approved" ? previous?.approved_at ?? now : null };
  const query = draftId
    ? supabase.from("outreach_emails").update(values).eq("id", draftId).eq("user_id", userId)
    : supabase.from("outreach_emails").insert({ ...values, user_id: userId });
  const { data, error } = await query.select(EMAIL_DRAFT_SELECT).maybeSingle();
  return error || !data ? { ok: false as const, kind: "error" } : { ok: true as const, item: data };
}

export async function duplicateManagedDraft(draftId: string) {
  const { supabase, userId } = await session();
  if (!userId) return { ok: false as const };
  const { data: source, error: readError } = await supabase.from("outreach_emails").select(EMAIL_DRAFT_SELECT).eq("id", draftId).eq("user_id", userId).maybeSingle();
  if (readError || !source) return { ok: false as const };
  const copy = { founder_id: source.founder_id, startup_id: source.startup_id, founder_name: source.founder_name,
    founder_role: source.founder_role, startup_name: source.startup_name, startup_industry: source.startup_industry,
    recipient_email: source.recipient_email, subject: source.subject ? `Copy of ${source.subject}`.slice(0, 300) : "",
    body: source.body, personalization_evidence: source.personalization_evidence ?? [], review_checklist: {},
    user_id: userId, status: "draft", ready_for_review_at: null, approved_at: null };
  const { data, error } = await supabase.from("outreach_emails").insert(copy).select(EMAIL_DRAFT_SELECT).single();
  return error || !data ? { ok: false as const } : { ok: true as const, item: data };
}

export async function deleteManagedDraft(draftId: string) {
  const { supabase, userId } = await session();
  if (!userId) return { ok: false as const };
  const { error, count } = await supabase.from("outreach_emails").delete({ count: "exact" }).eq("id", draftId).eq("user_id", userId);
  return { ok: !error && count !== 0 };
}
