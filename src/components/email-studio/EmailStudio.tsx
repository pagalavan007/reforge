"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { EmailDraft, EmailDraftInput, EmailDraftStatus } from "@/lib/email-drafts/email-drafts.mjs";
import { listEmailDrafts, validateDraft } from "@/lib/email-drafts/email-drafts.mjs";
import { deleteManagedDraft, duplicateManagedDraft, saveManagedDraft } from "@/app/(app)/email-studio/actions";
import { addApprovedDraftToTracker } from "@/app/(app)/outreach/actions";
import { createClient } from "@/lib/supabase/client";
import "./email-studio.css";

const browserSupabase = typeof window === "undefined" ? null : createClient();

export type FounderContext = {
  founderId: string; founderSlug: string; founderName: string; founderRole: string | null; founderLinkedin: string | null;
  startupId: string; startupSlug: string; startupName: string; industry: string | null; startupWebsite: string | null;
  reasons: string[];
};

type Props = { userId: string; contexts: FounderContext[]; initialContext: FounderContext | null; initialRecipientEmail?: string; discoveredContacts?: Array<{ email: string; status: string; verificationStatus: string; sourceUrl: string | null }>; returnTo: string; directoryReady: boolean };
type EditorValues = { contextKey: string; recipient_email: string; subject: string; body: string; status: EmailDraftStatus };
type GenerationOperation = "generate" | "improve_selection" | "shorten" | "expand" | "subject_lines" | "change_tone" | "rewrite";
type GenerationSuggestion = { operation: GenerationOperation; body?: string; text?: string; subjectLines?: string[]; warnings: string[]; provider: string; evidence?: Evidence[]; selectedRange?: { start: number; end: number } };
type Evidence = { source: string; label: string; value: string };
type GenerationOptions = { purpose: "internship" | "job" | "collaboration" | "introduction"; tone: "professional" | "friendly" | "concise" | "confident" | "formal" | "conversational"; length: "short" | "standard" | "detailed" };

const EMPTY: EditorValues = { contextKey: "", recipient_email: "", subject: "", body: "", status: "draft" };
const EMPTY_CONTACTS: NonNullable<Props["discoveredContacts"]> = [];
const STATUS_LABEL: Record<EmailDraftStatus, string> = { draft: "Draft", ready_for_review: "Ready for Review", approved: "Approved" };
const KEY = (context: FounderContext | null) => context ? `${context.founderId}:${context.startupId}` : "";

function valuesFor(context: FounderContext | null, recipientEmail = ""): EditorValues {
  return { ...EMPTY, contextKey: KEY(context), recipient_email: recipientEmail };
}

function valuesForDraft(draft: EmailDraft): EditorValues {
  return {
    contextKey: draft.founder_id && draft.startup_id ? `${draft.founder_id}:${draft.startup_id}` : "",
    recipient_email: draft.recipient_email ?? "", subject: draft.subject ?? "", body: draft.body ?? "", status: draft.status,
  };
}

function snapshot(values: EditorValues): string {
  return JSON.stringify(values);
}

function makeInput(values: EditorValues, context: FounderContext | null): EmailDraftInput {
  return {
    founder_id: context?.founderId ?? null, startup_id: context?.startupId ?? null,
    founder_name: context?.founderName ?? null, founder_role: context?.founderRole ?? null,
    startup_name: context?.startupName ?? null, startup_industry: context?.industry ?? null,
    recipient_email: values.recipient_email, subject: values.subject, body: values.body, status: values.status,
  };
}

function contextFromDraft(draft: EmailDraft | null, contexts: FounderContext[]): FounderContext | null {
  if (!draft?.founder_id || !draft.startup_id) return null;
  const found = contexts.find((item) => item.founderId === draft.founder_id && item.startupId === draft.startup_id);
  if (found) return found;
  if (!draft.founder_name && !draft.startup_name) return null;
  return {
    founderId: draft.founder_id, startupId: draft.startup_id, founderSlug: "", startupSlug: "",
    founderName: draft.founder_name ?? "Founder details unavailable", founderRole: draft.founder_role ?? null,
    founderLinkedin: null, startupName: draft.startup_name ?? "Startup details unavailable",
    industry: draft.startup_industry ?? null, startupWebsite: null, reasons: [],
  };
}

export function EmailStudio({ userId, contexts, initialContext, initialRecipientEmail = "", discoveredContacts = EMPTY_CONTACTS, returnTo, directoryReady }: Props) {
  const router = useRouter();
  const [drafts, setDrafts] = useState<EmailDraft[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [selected, setSelected] = useState<EmailDraft | null>(null);
  const initialValues = () => valuesFor(initialContext, initialRecipientEmail);
  const [values, setValues] = useState<EditorValues>(initialValues);
  const [baseline, setBaseline] = useState(() => snapshot(initialValues()));
  const [search, setSearch] = useState("");
  const [founderLookup, setFounderLookup] = useState("");
  const [lookupContexts, setLookupContexts] = useState<FounderContext[]>([]);
  const [lookupMessage, setLookupMessage] = useState("");
  const [activeContacts, setActiveContacts] = useState(discoveredContacts);
  const [statusFilter, setStatusFilter] = useState<"all" | EmailDraftStatus>("all");
  const [sortBy, setSortBy] = useState<"updated_at" | "created_at">("updated_at");
  const [evidence, setEvidence] = useState<Evidence[]>([]);
  const [reviewChecks, setReviewChecks] = useState({ recipient: false, facts: false, reviewed: false });
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [generationOptions, setGenerationOptions] = useState<GenerationOptions>({ purpose: "introduction", tone: "professional", length: "standard" });
  const [generation, setGeneration] = useState<GenerationSuggestion | null>(null);
  const [generationError, setGenerationError] = useState("");
  const [generating, setGenerating] = useState(false);
  const [generatedInEditor, setGeneratedInEditor] = useState(false);
  const [selection, setSelection] = useState<{ start: number; end: number; text: string } | null>(null);
  const [draftsOpen, setDraftsOpen] = useState(false);
  const [contextOpen, setContextOpen] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [writingToolsOpen, setWritingToolsOpen] = useState(false);
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const autoGeneratedFor = useRef("");
  const selectedDraftIdRef = useRef<string | null>(null);
  const allContexts = useMemo(() => [...contexts, ...lookupContexts.filter((extra) => !contexts.some((item) => KEY(item) === KEY(extra)))], [contexts, lookupContexts]);
  const selectedContextKey = selected?.founder_id && selected.startup_id ? `${selected.founder_id}:${selected.startup_id}` : "";
  const currentContext = allContexts.find((item) => KEY(item) === values.contextKey)
    ?? (values.contextKey === selectedContextKey ? contextFromDraft(selected, allContexts) : null);
  const dirty = snapshot(values) !== baseline;
  const valuesForInitialContext = () => valuesFor(initialContext, initialRecipientEmail);
  const wordCount = values.body.trim() ? values.body.trim().split(/\s+/).length : 0;
  const visibleDrafts = useMemo(() => drafts.filter((draft) => {
    const matchesStatus = statusFilter === "all" || draft.status === statusFilter;
    const text = [draft.founder_name, draft.startup_name, draft.subject, draft.recipient_email].filter(Boolean).join(" ").toLowerCase();
    return matchesStatus && text.includes(search.trim().toLowerCase());
  }).sort((a, b) => b[sortBy].localeCompare(a[sortBy])), [drafts, search, statusFilter, sortBy]);

  useEffect(() => {
    if (!browserSupabase) return;
    let active = true;
    void listEmailDrafts(browserSupabase, userId).then((result) => {
      if (!active) return;
      if (result.ok) setDrafts(result.items);
      else setLoadError(true);
      setLoading(false);
    });
    return () => { active = false; };
  }, [userId]);

  useEffect(() => {
    const query = founderLookup.trim();
    let active = true;
    const timer = window.setTimeout(() => {
      if (query.length < 2) { setLookupContexts([]); setLookupMessage(""); return; }
      void fetch(`/api/directory/founders?q=${encodeURIComponent(query)}`, { cache: "no-store" }).then(async (response) => {
        const result = await response.json() as { ok?: boolean; items?: FounderContext[]; error?: string };
        if (!active) return;
        if (!response.ok || !result.ok) { setLookupContexts([]); setLookupMessage(result.error ?? "Founder search is unavailable."); return; }
        setLookupContexts(result.items ?? []); setLookupMessage(result.items?.length ? `${result.items.length} founder and startup results` : "No founders matched that search.");
      }).catch(() => { if (active) setLookupMessage("Founder search is unavailable."); });
    }, 250);
    return () => { active = false; window.clearTimeout(timer); };
  }, [founderLookup]);

  useEffect(() => {
    const founderId = currentContext?.founderId ?? "";
    let active = true;
    const timer = window.setTimeout(() => {
      if (!founderId) { setActiveContacts([]); return; }
      if (founderId === initialContext?.founderId) { setActiveContacts(discoveredContacts); return; }
      void fetch(`/api/email-studio/contacts?founderId=${encodeURIComponent(founderId)}`, { cache: "no-store" }).then(async (response) => {
        const result = await response.json() as { ok?: boolean; contacts?: typeof discoveredContacts };
        if (active) setActiveContacts(response.ok && result.ok ? result.contacts ?? [] : []);
      }).catch(() => { if (active) setActiveContacts([]); });
    }, 0);
    return () => { active = false; window.clearTimeout(timer); };
  }, [currentContext?.founderId, initialContext?.founderId, discoveredContacts]);

  useEffect(() => {
    if (!draftsOpen) return;
    const closeOnEscape = (event: KeyboardEvent) => { if (event.key === "Escape") setDraftsOpen(false); };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [draftsOpen]);

  useEffect(() => {
    if (!dirty) return;
    const warnBeforeExit = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    const confirmInternalNavigation = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const target = event.target;
      if (!(target instanceof Element)) return;
      const link = target.closest<HTMLAnchorElement>("a[href]");
      if (!link || link.target || link.hasAttribute("download") || link.origin !== window.location.origin) return;
      if (link.pathname === window.location.pathname && link.search === window.location.search) return;
      event.preventDefault();
      if (window.confirm("You have unsaved email changes. Leave this page and discard them?")) {
        window.location.assign(link.href);
      }
    };
    window.addEventListener("beforeunload", warnBeforeExit);
    document.addEventListener("click", confirmInternalNavigation, true);
    return () => {
      window.removeEventListener("beforeunload", warnBeforeExit);
      document.removeEventListener("click", confirmInternalNavigation, true);
    };
  }, [dirty]);

  function startNew(context: FounderContext | null = initialContext) {
    if (dirty && !window.confirm("Discard your unsaved changes and start a new email?")) return;
    const next = context?.founderId === initialContext?.founderId ? valuesForInitialContext() : valuesFor(context);
    autoGeneratedFor.current = "";
    selectedDraftIdRef.current = null;
    setSelected(null); setValues(next); setBaseline(snapshot(next)); setErrors({}); setMessage(""); setGeneratedInEditor(false); setEvidence([]); setReviewChecks({ recipient: false, facts: false, reviewed: false }); setDraftsOpen(false); setPreviewOpen(false);
  }

  function openDraft(draft: EmailDraft) {
    if (dirty && !window.confirm("Discard your unsaved changes and open this draft?")) return;
    const next = valuesForDraft(draft);
    selectedDraftIdRef.current = draft.id;
    setSelected(draft); setValues(next); setBaseline(snapshot(next)); setErrors({}); setMessage(""); setGeneratedInEditor(false); setEvidence(draft.personalization_evidence ?? []); setReviewChecks({ recipient: false, facts: false, reviewed: false }); setDraftsOpen(false); setPreviewOpen(false);
  }

  async function retryDraftLoad() {
    if (!browserSupabase) { setLoadError(true); return; }
    setLoading(true); setLoadError(false);
    const result = await listEmailDrafts(browserSupabase, userId);
    if (result.ok) setDrafts(result.items);
    else setLoadError(true);
    setLoading(false);
  }

  function discardChanges() {
    if (selected) {
      const next = valuesForDraft(selected);
      setValues(next); setBaseline(snapshot(next));
    } else {
      const next = valuesForInitialContext();
      setValues(next); setBaseline(snapshot(next));
    }
    setErrors({}); setMessage("Changes discarded."); setGeneratedInEditor(false); setEvidence(selected?.personalization_evidence ?? []);
  }

  async function save() {
    if (!browserSupabase) { setMessage("The editor is still loading. Try again in a moment."); return; }
    const context = allContexts.find((item) => KEY(item) === values.contextKey)
      ?? (values.contextKey === selectedContextKey ? contextFromDraft(selected, allContexts) : null);
    const input = makeInput(values, context);
    const checked = validateDraft(input);
    if (!checked.valid) { setErrors(checked.errors); setMessage("Please review the highlighted fields."); return; }
    setBusy(true); setErrors({}); setMessage("");
    input.personalization_evidence = evidence;
    const result = await saveManagedDraft(input, selected?.id ?? null, reviewChecks);
    setBusy(false);
    if (!result.ok || !result.item) {
      setMessage(result.kind === "invalid" ? "Please review the highlighted fields." : result.kind === "transition" || result.kind === "checklist" ? result.message ?? "Review the workflow requirements." : "Couldn’t save this email. Check your connection and confirm the Email Studio migrations are applied.");
      if (result.errors) setErrors(result.errors);
      return;
    }
    const next = valuesForDraft(result.item);
    selectedDraftIdRef.current = result.item.id;
    setSelected(result.item); setValues(next); setBaseline(snapshot(next));
    setDrafts((previous) => [result.item!, ...previous.filter((item) => item.id !== result.item!.id)]);
    setMessage("Email saved.");
  }

  async function removeDraft() {
    if (!selected || !window.confirm("Delete this email draft? This can’t be undone.")) return;
    if (!browserSupabase) { setMessage("The editor is still loading. Try again in a moment."); return; }
    setBusy(true);
    const result = await deleteManagedDraft(selected.id);
    setBusy(false);
    if (!result.ok) { setMessage("Couldn’t delete this email. Try again."); return; }
    setDrafts((previous) => previous.filter((item) => item.id !== selected.id));
    const next = valuesForInitialContext();
    selectedDraftIdRef.current = null;
    setSelected(null); setValues(next); setBaseline(snapshot(next)); setErrors({}); setMessage("Email deleted."); setGeneratedInEditor(false);
  }

  async function duplicateDraft() {
    if (!selected || !window.confirm("Duplicate the last saved version of this email?")) return;
    if (dirty && !window.confirm("This will duplicate the saved version and discard your unsaved changes. Continue?")) return;
    setBusy(true);
    const result = await duplicateManagedDraft(selected.id);
    setBusy(false);
    if (!result.ok || !result.item) { setMessage("Couldn’t duplicate this email. Try again."); return; }
    const next = valuesForDraft(result.item); setDrafts((previous) => [result.item!, ...previous]); selectedDraftIdRef.current = result.item.id; setSelected(result.item); setValues(next); setBaseline(snapshot(next)); setEvidence(result.item.personalization_evidence ?? []); setReviewChecks({ recipient: false, facts: false, reviewed: false }); setMessage("Draft duplicated.");
  }

  async function trackApprovedDraft() {
    if (!selected || values.status !== "approved" || dirty) return;
    setBusy(true); setMessage("");
    const result = await addApprovedDraftToTracker(selected.id);
    setBusy(false);
    if (!result.ok) {
      setMessage(result.kind === "not_approved" ? "Approve and save this email before adding it to Outreach." : "Couldn’t add this email to Outreach. Try again.");
      return;
    }
    router.push(`/outreach?record=${encodeURIComponent(result.record.id)}`);
  }

  function update<K extends keyof EditorValues>(key: K, value: EditorValues[K]) {
    setValues((previous) => {
      const next: EditorValues = { ...previous, [key]: value, ...((previous.status !== "draft" && key !== "status") ? { status: "draft" as const } : {}) };
      if (key === "contextKey" && value !== KEY(initialContext) && previous.recipient_email === initialRecipientEmail) next.recipient_email = "";
      return next;
    });
    setGeneration(null);
    setGenerationError("");
    if (key === "recipient_email" || key === "subject" || key === "body") setErrors((previous) => ({ ...previous, [key]: "" }));
    setMessage("");
    if (key === "body" || key === "contextKey") setEvidence([]);
  }

  const generate = useCallback(async (operation: GenerationOperation, autoApply = false) => {
    if (operation === "improve_selection" && !selection?.text) {
      setGenerationError("Select the passage you want to improve in the message first.");
      return;
    }
    if ((operation === "shorten" || operation === "expand" || operation === "change_tone" || operation === "rewrite") && !values.body.trim()) {
      setGenerationError("Write a message first, or generate an initial draft.");
      return;
    }
    const selected = allContexts.find((item) => KEY(item) === values.contextKey) ?? currentContext;
    const requestContextKey = values.contextKey;
    const selectedDraftId = selectedDraftIdRef.current;
    setGenerating(true); setGeneration(null); setGenerationError("");
    try {
      const response = await fetch("/api/email-studio/generate", {
        method: "POST", headers: { "Content-Type": "application/json" }, cache: "no-store",
        body: JSON.stringify({ ...generationOptions, operation, founderSlug: selected?.founderSlug ?? "", startupSlug: selected?.startupSlug ?? "", currentBody: values.body, selectedText: operation === "improve_selection" ? selection?.text ?? "" : "" }),
      });
      const result = await response.json() as GenerationSuggestion & { ok?: boolean; error?: string };
      if (!response.ok || result.ok === false) throw new Error(result.error || "Email generation is unavailable. Try again or continue editing manually.");
      setGeneration({ operation, body: result.body, text: result.text, subjectLines: result.subjectLines, warnings: result.warnings ?? [], provider: result.provider ?? "local", evidence: result.evidence ?? [], selectedRange: operation === "improve_selection" && selection ? { start: selection.start, end: selection.end } : undefined });
      if (autoApply && operation === "generate" && result.body) {
        setValues((previous) => {
          if (selectedDraftIdRef.current !== selectedDraftId || previous.contextKey !== requestContextKey || previous.body.trim()) return previous;
          return { ...previous, subject: previous.subject || result.subjectLines?.[0] || "", body: result.body!, status: "draft" };
        });
        if (selectedDraftIdRef.current === selectedDraftId) {
          setEvidence(result.evidence ?? []);
          setGeneratedInEditor(true);
        }
      }
    } catch (error) {
      setGenerationError(error instanceof Error ? error.message : "Email generation is unavailable. Try again or continue editing manually.");
    } finally {
      setGenerating(false);
    }
  }, [selection, values.body, values.contextKey, allContexts, currentContext, generationOptions]);

  useEffect(() => {
    const key = values.contextKey;
    if (!key || selected || autoGeneratedFor.current === key) return;
    autoGeneratedFor.current = key;
    setWritingToolsOpen(true);
    void generate("generate", true);
  }, [values.contextKey, selected, generate]);

  function applyGeneratedMessage() {
    if (!generation) return;
    if (generation.operation === "improve_selection" && generation.text && generation.selectedRange) {
      const nextBody = `${values.body.slice(0, generation.selectedRange.start)}${generation.text}${values.body.slice(generation.selectedRange.end)}`;
      update("body", nextBody); setSelection(null); setGeneratedInEditor(true); return;
    }
    const suggestedBody = generation.operation === "generate" ? generation.body : generation.text;
    if (suggestedBody) { update("body", suggestedBody); if (generation.operation === "generate") setEvidence(generation.evidence ?? []); setGeneratedInEditor(true); }
  }

  function applyGeneratedSubject(subject: string) {
    update("subject", subject);
    setGeneratedInEditor(true);
  }

  return (
    <div className="rf-email">
      <header className="rf-email__head">
        <div>
          <p className="rf-email__eyebrow">Workspace · Compose</p>
          <h1 className="rf-email__title">Email Studio</h1>
          <p className="rf-email__lede">A quiet space to write, review, and keep your introductions organized.</p>
        </div>
        <div className="rf-email__head-actions">
          <p className={`rf-email__saved${dirty ? " is-dirty" : ""}`} role="status"><i />{dirty ? "Unsaved changes" : message || "All changes saved"}</p>
          <button type="button" className="rf-email__button rf-email__button--quiet" aria-expanded={draftsOpen} onClick={() => setDraftsOpen(true)}>Drafts{drafts.length ? ` · ${drafts.length}` : ""}</button>
          <button type="button" className="rf-email__button rf-email__button--primary" onClick={() => startNew(initialContext)}>New Email</button>
        </div>
      </header>
      <div className="rf-email__return"><Link href={returnTo}>← Back to founders</Link></div>

      {loadError && <div className="rf-email__notice rf-email__notice--error" role="alert"><span>Saved drafts couldn’t be loaded. Check your Supabase connection and whether the Email Studio migrations are applied.</span><button type="button" onClick={() => void retryDraftLoad()}>Retry</button></div>}
      {!directoryReady && <p className="rf-email__notice" role="status">Founder details aren’t available right now. You can still write and save a standalone email.</p>}

      <section className="rf-email__editor" aria-label="Email editor">
        <div className="rf-email__editor-top">
          <div><p className="rf-email__kicker">{selected ? "Editing saved email" : currentContext ? "A note to a founder" : "New composition"}</p>{selected?.status === "approved" && <p className="rf-email__saved">Approved{selected.approved_at ? ` · ${new Date(selected.approved_at).toLocaleDateString("en-IN")}` : ""} · editing returns this to Draft</p>}</div>
          <div className="rf-email__view-tools"><div className="rf-email__view-toggle" aria-label="Email view"><button type="button" aria-pressed={!previewOpen} onClick={() => setPreviewOpen(false)}>Edit</button><button type="button" aria-pressed={previewOpen} onClick={() => setPreviewOpen(true)}>Preview</button></div><label className="rf-email__sr" htmlFor="rf-email-status">Email status</label><select id="rf-email-status" className="rf-email__status-select" value={values.status} onChange={(event) => update("status", event.target.value as EmailDraftStatus)}>{Object.entries(STATUS_LABEL).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></div>
        </div>
        {values.status === "ready_for_review" && <p className="rf-email__notice">Ready for Review is a saved checkpoint. Approval requires the review checks below.</p>}
        {generatedInEditor && <p className="rf-email__generated-note" role="note">Generated wording is editable. Check its factual claims against the sources before approval.</p>}

        {!previewOpen ? <>
          <div className="rf-email__recipient-row">
            <label className="rf-email__field"><span>Founder <small>Optional</small></span><select className="rf-email__control" value={values.contextKey} onChange={(event) => update("contextKey", event.target.value)}><option value="">Standalone email</option>{allContexts.map((context) => <option key={KEY(context)} value={KEY(context)}>{context.founderName}{context.founderRole ? ` · ${context.founderRole}` : ""} at {context.startupName}</option>)}</select></label>
            <label className="rf-email__field"><span>Search all founders</span><input className="rf-email__control" type="search" value={founderLookup} maxLength={100} placeholder="Name, startup or keyword" onChange={(event) => setFounderLookup(event.target.value)} /></label>
            {lookupMessage && <p className="rf-email__review-note" role="status">{lookupMessage}</p>}
            <label className="rf-email__field"><span>To <small>Confirm the address yourself</small></span><input className="rf-email__control" type="email" inputMode="email" maxLength={254} placeholder="Enter recipient email" value={values.recipient_email} onChange={(event) => update("recipient_email", event.target.value)} aria-invalid={Boolean(errors.recipient_email)} />{errors.recipient_email && <em>{errors.recipient_email}</em>}</label>
          </div>
          {currentContext && activeContacts.length > 0 && <label className="rf-email__field"><span>Publicly discovered addresses</span><select className="rf-email__control" value={values.recipient_email} onChange={(event) => update("recipient_email", event.target.value)}><option value="">Choose a discovered address</option>{activeContacts.map((contact) => <option key={contact.email} value={contact.email}>{contact.email} · {contact.verificationStatus === "DOMAIN_VALID" ? "MX domain record found" : "Domain unverified"}</option>)}</select>{activeContacts.find((contact) => contact.email === values.recipient_email)?.sourceUrl && <a href={activeContacts.find((contact) => contact.email === values.recipient_email)?.sourceUrl ?? "#"} target="_blank" rel="noopener noreferrer nofollow">Review public source</a>}<small>Public listing does not confirm mailbox ownership or deliverability.</small></label>}
          {initialRecipientEmail && values.contextKey === KEY(initialContext) && values.recipient_email === initialRecipientEmail && <p className="rf-email__review-note" role="note">This address was publicly listed on a startup page. Its mailbox hasn’t been verified; confirm it before use.</p>}

          <button className="rf-email__context-toggle" type="button" aria-expanded={contextOpen} onClick={() => setContextOpen((open) => !open)}>{currentContext ? `${currentContext.founderName} · ${currentContext.startupName}` : "Founder context"}<span>{contextOpen ? "Hide details" : currentContext ? "Show details" : "Add a founder"}</span></button>
          {contextOpen && <div className="rf-email__context-inline">{currentContext ? <><p><strong>{currentContext.founderName}</strong>{currentContext.founderRole ? ` · ${currentContext.founderRole}` : ""} at <strong>{currentContext.startupName}</strong>{currentContext.industry ? ` · ${currentContext.industry}` : ""}</p><div className="rf-email__public-links">{currentContext.founderLinkedin && <a href={currentContext.founderLinkedin} target="_blank" rel="noopener noreferrer nofollow">Founder profile ↗</a>}{currentContext.startupWebsite && <a href={currentContext.startupWebsite} target="_blank" rel="noopener noreferrer nofollow">Startup website ↗</a>}{currentContext.founderSlug && <Link href={`/discover/${encodeURIComponent(currentContext.founderSlug)}`}>Directory profile ↗</Link>}</div>{currentContext.reasons.length > 0 && <ul>{currentContext.reasons.map((reason) => <li key={reason}>{reason}</li>)}</ul>}</> : <p>{directoryReady ? "Choose a founder above, or continue with a standalone email." : "The directory could not be loaded. No founder details have been added."}</p>}</div>}

          <label className="rf-email__field rf-email__subject"><span>Subject</span><input className="rf-email__control" maxLength={300} placeholder="A clear, personal subject" value={values.subject} onChange={(event) => update("subject", event.target.value)} aria-invalid={Boolean(errors.subject)} />{errors.subject && <em>{errors.subject}</em>}</label>

          <div className="rf-email__writing-bar"><button type="button" className="rf-email__button rf-email__button--quiet" aria-expanded={writingToolsOpen} onClick={() => setWritingToolsOpen((open) => !open)}>{writingToolsOpen ? "Close writing tools" : "Draft with ReachForge"}</button><span>Optional · generated text stays editable</span></div>
          {writingToolsOpen && <section className="rf-email__generator" aria-label="Personalized email generation">
            <div className="rf-email__generation-options">
              <label>Purpose<select className="rf-email__control" value={generationOptions.purpose} onChange={(event) => { setGenerationOptions((previous) => ({ ...previous, purpose: event.target.value as GenerationOptions["purpose"] })); setGeneration(null); }}><option value="internship">Internship</option><option value="job">Job Opportunity</option><option value="collaboration">Collaboration</option><option value="introduction">General Introduction</option></select></label>
              <label>Tone<select className="rf-email__control" value={generationOptions.tone} onChange={(event) => { setGenerationOptions((previous) => ({ ...previous, tone: event.target.value as GenerationOptions["tone"] })); setGeneration(null); }}><option value="professional">Professional</option><option value="friendly">Friendly</option><option value="concise">Concise</option><option value="confident">Confident</option><option value="formal">Formal</option><option value="conversational">Conversational</option></select></label>
              <label>Length<select className="rf-email__control" value={generationOptions.length} onChange={(event) => { setGenerationOptions((previous) => ({ ...previous, length: event.target.value as GenerationOptions["length"] })); setGeneration(null); }}><option value="short">Short</option><option value="standard">Standard</option><option value="detailed">Detailed</option></select></label>
            </div>
            <div className="rf-email__generation-actions"><button type="button" className="rf-email__button rf-email__button--primary" disabled={generating} onClick={() => void generate("generate")}>{generating ? "Preparing suggestion…" : "Generate draft"}</button><button type="button" className="rf-email__button rf-email__button--quiet" disabled={generating} onClick={() => void generate("subject_lines")}>Subject ideas</button><details className="rf-email__more-tools"><summary>More writing tools</summary><div><button type="button" disabled={generating || !selection?.text} onClick={() => void generate("improve_selection")}>Improve selection</button><button type="button" disabled={generating || !values.body.trim()} onClick={() => void generate("change_tone")}>Change tone</button><button type="button" disabled={generating || !values.body.trim()} onClick={() => void generate("rewrite")}>Rewrite message</button><button type="button" disabled={generating || !values.body.trim()} onClick={() => void generate("shorten")}>Shorten message</button><button type="button" disabled={generating || !values.body.trim()} onClick={() => void generate("expand")}>Expand message</button></div></details></div>
            <p className="rf-email__generator-note">Uses saved profile details and available directory context. No resume file is sent to an external service.</p>
            {generationError && <p className="rf-email__notice rf-email__notice--error" role="alert">{generationError}</p>}
            {generation && <div className="rf-email__suggestion" aria-live="polite"><div className="rf-email__suggestion-title"><p>Suggestion · {generation.provider}</p><button type="button" onClick={() => setGeneration(null)} aria-label="Dismiss suggestion">×</button></div>{generation.warnings.length > 0 && <ul className="rf-email__generation-warnings">{generation.warnings.map((warning) => <li key={warning}>{warning}</li>)}</ul>}{generation.body && <div className="rf-email__suggestion-body">{generation.body}</div>}{generation.text && <div className="rf-email__suggestion-body">{generation.text}</div>}{generation.subjectLines && <ul className="rf-email__subject-options">{generation.subjectLines.map((subject) => <li key={subject}><span>{subject}</span><button type="button" onClick={() => applyGeneratedSubject(subject)}>Use</button></li>)}</ul>}{(generation.body || generation.text) && <button type="button" className="rf-email__button rf-email__button--primary" onClick={applyGeneratedMessage}>{generation.operation === "improve_selection" ? "Replace selection" : generation.operation === "generate" ? "Use this draft" : "Replace message"}</button>}</div>}
          </section>}

          <label className="rf-email__field rf-email__message"><span>Message <small>{selection?.text ? "Selection ready for writing tools" : "Your message"}</small></span><textarea ref={bodyRef} className="rf-email__control rf-email__body" maxLength={10000} placeholder="Write a concise introduction. Say what connects your work to theirs, then make a clear, polite request." value={values.body} onChange={(event) => update("body", event.target.value)} onSelect={(event) => { const start = event.currentTarget.selectionStart; const end = event.currentTarget.selectionEnd; setSelection(end > start ? { start, end, text: event.currentTarget.value.slice(start, end) } : null); }} aria-invalid={Boolean(errors.body)} />{errors.body && <em>{errors.body}</em>}</label>
          <div className="rf-email__counts"><span>{values.body.length.toLocaleString()} characters</span><span>{wordCount.toLocaleString()} words</span></div>
          <details className="rf-email__evidence"><summary>Personalization evidence{evidence.length ? ` · ${evidence.length}` : ""}</summary>{evidence.length ? <ul>{evidence.map((item, index) => <li key={`${item.source}-${item.label}-${index}`}><strong>{item.label}</strong><span>{item.value}</span><small>{item.source === "directory" ? "Directory context" : "Saved profile detail"}</small></li>)}</ul> : <p>No generated evidence is attached. Review manually written claims against your sources.</p>}</details>
        </> : <article className="rf-email__preview" aria-label="Email preview"><p className="rf-email__preview-label">To</p><p className="rf-email__preview-to">{values.recipient_email || "Recipient not set"}</p><hr /><p className="rf-email__preview-label">Subject</p><p className="rf-email__preview-subject">{values.subject || "Your subject line"}</p><div className="rf-email__preview-body">{values.body || <span>Your message will appear here as you write.</span>}</div></article>}

        <p className="rf-email__review-note" role="note">{values.recipient_email ? "Confirm the recipient address yourself; the directory does not provide email addresses." : "Recipient email is missing. Enter an address you have verified before approval."} {evidence.length ? "Generated evidence is available above; check any manual edits against it." : "Manually written claims have not been verified against profile or directory sources."}</p>

        {values.status === "approved" && <section className="rf-email__checklist" aria-label="Final review checklist"><p className="rf-email__kicker">Final review</p><label><input type="checkbox" checked={reviewChecks.recipient} onChange={(event) => setReviewChecks((current) => ({ ...current, recipient: event.target.checked }))} /> I confirmed the recipient address myself.</label><label><input type="checkbox" checked={reviewChecks.facts} onChange={(event) => setReviewChecks((current) => ({ ...current, facts: event.target.checked }))} /> I checked factual claims against available evidence.</label><label><input type="checkbox" checked={reviewChecks.reviewed} onChange={(event) => setReviewChecks((current) => ({ ...current, reviewed: event.target.checked }))} /> I reviewed and approve this draft.</label></section>}
        <div className="rf-email__actions"><button type="button" className="rf-email__button rf-email__button--primary" disabled={busy || !dirty || (values.status === "approved" && !Object.values(reviewChecks).every(Boolean))} onClick={() => void save()}>{busy ? "Saving…" : values.status === "approved" ? "Approve Email" : values.status === "ready_for_review" ? "Save for Review" : "Save Draft"}</button><button type="button" className="rf-email__button rf-email__button--quiet" disabled={busy || !dirty} onClick={discardChanges}>Discard changes</button>{selected?.status === "approved" && values.status === "approved" && <button type="button" className="rf-email__button rf-email__button--quiet" disabled={busy || dirty} onClick={() => void trackApprovedDraft()}>Add to Outreach</button>}{selected && <><button type="button" className="rf-email__button rf-email__button--quiet" disabled={busy} onClick={() => void duplicateDraft()}>Duplicate</button><button type="button" className="rf-email__delete" disabled={busy} onClick={() => void removeDraft()}>Delete</button></>}{message && <span className="rf-email__action-message" role={message.includes("Couldn’t") ? "alert" : "status"}>{message}</span>}</div>
      </section>

      {draftsOpen && <div className="rf-email__drawer-wrap"><button type="button" className="rf-email__scrim" aria-label="Close drafts" onClick={() => setDraftsOpen(false)} /><aside className="rf-email__drawer" role="dialog" aria-modal="true" aria-labelledby="rf-email-drawer-title"><header><div><p className="rf-email__eyebrow">Your workspace</p><h2 id="rf-email-drawer-title">Saved drafts <span>{drafts.length}</span></h2></div><button type="button" className="rf-email__drawer-close" aria-label="Close drafts" onClick={() => setDraftsOpen(false)}>×</button></header><div className="rf-email__drawer-filters"><label className="rf-email__sr" htmlFor="rf-email-search">Search drafts</label><input id="rf-email-search" className="rf-email__control" type="search" placeholder="Search founder, startup or subject" value={search} onChange={(event) => setSearch(event.target.value)} /><div><label><span>Status</span><select id="rf-email-filter" className="rf-email__control" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value as typeof statusFilter)}><option value="all">All statuses</option><option value="draft">Draft</option><option value="ready_for_review">Ready for Review</option><option value="approved">Approved</option></select></label><label><span>Sort</span><select id="rf-email-sort" className="rf-email__control" value={sortBy} onChange={(event) => setSortBy(event.target.value as typeof sortBy)}><option value="updated_at">Recently updated</option><option value="created_at">Recently created</option></select></label></div></div>{loading ? <p className="rf-email__empty" role="status">Loading drafts…</p> : loadError ? <div className="rf-email__empty"><p>Drafts are unavailable because their database request failed.</p><button type="button" className="rf-email__text-button" onClick={() => void retryDraftLoad()}>Retry</button></div> : visibleDrafts.length ? <ul className="rf-email__draft-list">{visibleDrafts.map((draft) => <li key={draft.id}><button type="button" className={`rf-email__draft${selected?.id === draft.id ? " is-active" : ""}`} onClick={() => openDraft(draft)}><span className={`rf-email__status rf-email__status--${draft.status}`}>{STATUS_LABEL[draft.status]}</span><strong>{draft.subject || "Untitled email"}</strong><span>{draft.founder_name || draft.startup_name || draft.recipient_email || "No founder selected"}</span><time dateTime={draft.updated_at}>{new Date(draft.updated_at).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}</time></button></li>)}</ul> : <div className="rf-email__empty"><p>{drafts.length ? "No drafts match those filters." : "No saved drafts yet."}</p>{!drafts.length && <button type="button" className="rf-email__text-button" onClick={() => startNew(initialContext)}>Start your first email</button>}</div>}</aside></div>}
    </div>
  );
}
