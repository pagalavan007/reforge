export type EmailDraftStatus = "draft" | "ready_for_review" | "approved";
export type EmailDraftInput = {
  founder_id?: string | null; startup_id?: string | null; founder_name?: string | null; founder_role?: string | null;
  startup_name?: string | null; startup_industry?: string | null; recipient_email?: string; subject?: string; body?: string;
  status?: EmailDraftStatus; personalization_evidence?: { source: string; label: string; value: string }[];
};
export type EmailDraft = EmailDraftInput & {
  id: string; user_id: string; recipient_email: string; subject: string; body: string; status: EmailDraftStatus;
  personalization_evidence?: { source: string; label: string; value: string }[]; ready_for_review_at?: string | null; approved_at?: string | null;
  created_at: string; updated_at: string;
};
export const EMAIL_DRAFT_STATUSES: readonly EmailDraftStatus[];
export const EMAIL_DRAFT_TABLE: string;
export const EMAIL_DRAFT_SELECT: "id, user_id, founder_id, startup_id, founder_name, founder_role, startup_name, startup_industry, recipient_email, subject, body, status, personalization_evidence, review_checklist, ready_for_review_at, approved_at, created_at, updated_at";
export const EMAIL_DRAFT_LIMITS: Readonly<{ recipient: number; subject: number; body: number }>;
export function cleanDraft(input?: EmailDraftInput | null): Required<EmailDraftInput>;
export function validateDraft(input?: EmailDraftInput | null): { valid: boolean; errors: Record<string, string>; draft: Required<EmailDraftInput> };
export function validateStatusTransition(previous: EmailDraftStatus, next: EmailDraftStatus, checklist?: { recipient?: boolean; facts?: boolean; reviewed?: boolean }): { valid: boolean; error?: string };
export function listEmailDrafts(supabase: unknown, userId: string): Promise<{ ok: boolean; kind?: string; items: EmailDraft[] }>;
export function saveEmailDraft(supabase: unknown, userId: string, input: EmailDraftInput, draftId?: string | null): Promise<{ ok: boolean; kind?: string; errors?: Record<string, string>; item?: EmailDraft }>;
export function deleteEmailDraft(supabase: unknown, userId: string, draftId: string): Promise<{ ok: boolean; kind?: string }>;
