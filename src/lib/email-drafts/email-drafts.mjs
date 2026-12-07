/**
 * Email Studio persistence helpers. Queries always carry the verified session client and an explicit owner filter;
 * Supabase RLS remains the authority. This module never sends email.
 */

export const EMAIL_DRAFT_STATUSES = Object.freeze(["draft", "ready_for_review", "approved"]);
export const EMAIL_DRAFT_TABLE = "outreach_emails";
export const EMAIL_DRAFT_LIMITS = Object.freeze({ recipient: 254, subject: 300, body: 10000 });
export const EMAIL_DRAFT_SELECT = "id, user_id, founder_id, startup_id, founder_name, founder_role, startup_name, startup_industry, recipient_email, subject, body, status, personalization_evidence, review_checklist, ready_for_review_at, approved_at, created_at, updated_at";

export function validateStatusTransition(previous, next, checklist = {}) {
  const allowed = previous === next || (previous === "draft" && next === "ready_for_review")
    || (previous === "ready_for_review" && ["draft", "approved"].includes(next))
    || (previous === "approved" && next === "draft");
  if (!allowed) return { valid: false, error: "That status transition is not allowed." };
  if (next === "approved" && !(checklist.recipient && checklist.facts && checklist.reviewed)) {
    return { valid: false, error: "Complete the review checklist before approval." };
  }
  return { valid: true };
}

export function cleanDraft(input = {}) {
  const source = input && typeof input === "object" ? input : {};
  const text = (value, limit) => (typeof value === "string" ? value.replace(/\r\n?/g, "\n").slice(0, limit) : "");
  return {
    founder_id: typeof source.founder_id === "string" ? source.founder_id : null,
    startup_id: typeof source.startup_id === "string" ? source.startup_id : null,
    founder_name: text(source.founder_name, 160) || null,
    founder_role: text(source.founder_role, 160) || null,
    startup_name: text(source.startup_name, 160) || null,
    startup_industry: text(source.startup_industry, 160) || null,
    recipient_email: text(source.recipient_email, EMAIL_DRAFT_LIMITS.recipient).trim(),
    subject: text(source.subject, EMAIL_DRAFT_LIMITS.subject),
    body: text(source.body, EMAIL_DRAFT_LIMITS.body),
    status: EMAIL_DRAFT_STATUSES.includes(source.status) ? source.status : "draft",
    personalization_evidence: Array.isArray(source.personalization_evidence) ? source.personalization_evidence.filter((item) => item && typeof item.label === "string" && typeof item.value === "string").slice(0, 20) : [],
  };
}

export function validateDraft(input = {}) {
  const draft = cleanDraft(input);
  const errors = {};
  if (draft.recipient_email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(draft.recipient_email)) {
    errors.recipient_email = "Enter a valid recipient email, or leave it blank until you know it.";
  }
  if (draft.status === "ready_for_review" || draft.status === "approved") {
    if (!draft.recipient_email) errors.recipient_email = "Add a recipient before moving this email out of Draft.";
    if (!draft.subject.trim()) errors.subject = "Add a subject before moving this email out of Draft.";
    if (!draft.body.trim()) errors.body = "Add a message before moving this email out of Draft.";
  }
  return { valid: Object.keys(errors).length === 0, errors, draft };
}

export async function listEmailDrafts(supabase, userId) {
  if (typeof userId !== "string" || !userId) return { ok: false, kind: "session", items: [] };
  try {
    const items = [];
    const pageSize = 1000;
    for (let offset = 0; ; offset += pageSize) {
      const { data, error } = await supabase
        .from(EMAIL_DRAFT_TABLE)
        .select(EMAIL_DRAFT_SELECT)
        .eq("user_id", userId)
        .order("updated_at", { ascending: false })
        .range(offset, offset + pageSize - 1);
      if (error) return { ok: false, kind: "error", items: [] };
      const page = Array.isArray(data) ? data : [];
      items.push(...page);
      if (page.length < pageSize) break;
    }
    return { ok: true, items };
  } catch {
    return { ok: false, kind: "error", items: [] };
  }
}

export async function saveEmailDraft(supabase, userId, input, draftId = null) {
  if (typeof userId !== "string" || !userId) return { ok: false, kind: "session" };
  const checked = validateDraft(input);
  if (!checked.valid) return { ok: false, kind: "invalid", errors: checked.errors };
  try {
    if (typeof draftId === "string" && draftId) {
      const { data, error } = await supabase
        .from(EMAIL_DRAFT_TABLE)
        .update({ ...checked.draft, updated_at: new Date().toISOString() })
        .eq("id", draftId)
        .eq("user_id", userId)
        .select(EMAIL_DRAFT_SELECT)
        .maybeSingle();
      if (error || !data) return { ok: false, kind: "error" };
      return { ok: true, item: data };
    }
    const { data, error } = await supabase
      .from(EMAIL_DRAFT_TABLE)
      .insert({ ...checked.draft, user_id: userId })
      .select(EMAIL_DRAFT_SELECT)
      .single();
    if (error || !data) return { ok: false, kind: "error" };
    return { ok: true, item: data };
  } catch {
    return { ok: false, kind: "error" };
  }
}

export async function deleteEmailDraft(supabase, userId, draftId) {
  if (typeof userId !== "string" || !userId) return { ok: false, kind: "session" };
  if (typeof draftId !== "string" || !draftId) return { ok: false, kind: "invalid" };
  try {
    const { error, count } = await supabase
      .from(EMAIL_DRAFT_TABLE)
      .delete({ count: "exact" })
      .eq("id", draftId)
      .eq("user_id", userId);
    if (error || count === 0) return { ok: false, kind: "error" };
    return { ok: true };
  } catch {
    return { ok: false, kind: "error" };
  }
}
