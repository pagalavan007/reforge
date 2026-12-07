"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import { addOutreachNote, loadOutreachDetail, loadOutreachPage, loadTrackerStats, updateOutreachRecord, type OutreachActivity, type OutreachRow, type OutreachStatus } from "@/app/(app)/outreach/actions";
import { OUTREACH_STATUSES, OUTREACH_TRANSITIONS } from "@/lib/outreach-tracker/workflow.mjs";
import "./outreach-tracker.css";

const LABELS: Record<OutreachStatus, string> = { draft: "Draft", approved: "Approved", sent: "Sent", replied: "Replied", follow_up: "Follow-up", closed: "Closed" };
const STATUS_LIST: OutreachStatus[] = [...OUTREACH_STATUSES];
const shortDate = (value: string | null) => value ? new Date(value).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "Not recorded";
const longDate = (value: string) => new Date(value).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });
const localDate = () => { const date = new Date(); return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`; };

export function OutreachTracker({ initialRecordId = "" }: { initialRecordId?: string }) {
  const [stats, setStats] = useState<{ total: number; drafts: number; sent: number; replies: number; followUpsDue: number } | null>(null);
  const [rows, setRows] = useState<OutreachRow[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");
  const [statsError, setStatsError] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [dueFilter, setDueFilter] = useState<"all" | "today" | "overdue">("all");
  const [sort, setSort] = useState<"updated_at" | "created_at">("updated_at");
  const [selectedId, setSelectedId] = useState(initialRecordId);
  const [detail, setDetail] = useState<{ record: OutreachRow; activities: OutreachActivity[] } | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState("");
  const [nextStatus, setNextStatus] = useState<OutreachStatus | "">("");
  const [followUpDate, setFollowUpDate] = useState("");
  const [noteText, setNoteText] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");

  const reload = useCallback(async () => {
    setLoading(true); setError("");
    const [statsResult, pageResult] = await Promise.all([loadTrackerStats(), loadOutreachPage({ offset: 0, search, status: statusFilter, sort, due: dueFilter, localDate: localDate() })]);
    if (statsResult.ok) { setStats(statsResult.stats); setStatsError(""); }
    else setStatsError("Outreach overview counts are unavailable right now.");
    if (pageResult.ok) { setRows(pageResult.items); setHasMore(pageResult.hasMore); setError(""); }
    else { setRows([]); setHasMore(false); setError("We couldn’t load your outreach. Please try again."); }
    setLoading(false);
  }, [search, statusFilter, sort, dueFilter]);

  useEffect(() => {
    const timer = window.setTimeout(() => { void reload(); }, 0);
    return () => window.clearTimeout(timer);
  }, [reload]);
  useEffect(() => {
    if (!selectedId) return;
    let active = true;
    const timer = window.setTimeout(() => {
      setDetailLoading(true); setDetailError("");
      void loadOutreachDetail(selectedId).then((result) => {
        if (!active) return;
        if (result.ok) {
          setDetail({ record: result.record, activities: result.activities });
          setNextStatus(result.record.status); setFollowUpDate(result.record.next_follow_up_at?.slice(0, 10) ?? "");
        } else { setDetail(null); setDetailError(result.kind === "not_found" ? "This outreach record is unavailable." : "Couldn’t load the activity history."); }
        setDetailLoading(false);
      });
    }, 0);
    return () => { active = false; window.clearTimeout(timer); };
  }, [selectedId]);

  const canLoadMore = hasMore && !loading && !loadingMore;
  async function loadMore() {
    setLoadingMore(true);
    const result = await loadOutreachPage({ offset: rows.length, search, status: statusFilter, sort, due: dueFilter, localDate: localDate() });
    if (result.ok) { setRows((current) => [...current, ...result.items]); setHasMore(result.hasMore); }
    else setError("Couldn’t load more outreach records.");
    setLoadingMore(false);
  }

  async function saveStatus() {
    if (!detail || !nextStatus) return;
    if (nextStatus === "sent" && detail.record.status !== "sent" && !window.confirm("Only confirm this after you have sent the email yourself. No email will be sent by ReachForge. Mark as Sent?")) return;
    setBusy(true); setNotice("");
    const result = await updateOutreachRecord(detail.record.id, nextStatus, followUpDate || null);
    setBusy(false);
    if (!result.ok) { setNotice("That status change isn’t available. Refresh the record and try again."); return; }
    setRows((current) => current.map((item) => item.id === result.record.id ? result.record : item));
    const refreshed = await loadOutreachDetail(result.record.id);
    if (refreshed.ok) setDetail({ record: refreshed.record, activities: refreshed.activities });
    await reload(); setNotice("Outreach updated.");
  }

  async function cancelFollowUp() {
    if (!detail?.record.next_follow_up_at || !window.confirm("Cancel this scheduled follow-up date? The outreach record will remain in its current status.")) return;
    setBusy(true); setNotice("");
    const result = await updateOutreachRecord(detail.record.id, detail.record.status, null);
    setBusy(false);
    if (!result.ok) { setNotice("Couldn’t cancel this follow-up. Refresh the record and try again."); return; }
    const refreshed = await loadOutreachDetail(detail.record.id);
    if (refreshed.ok) setDetail({ record: refreshed.record, activities: refreshed.activities });
    await reload(); setFollowUpDate(""); setNotice("Scheduled follow-up cancelled.");
  }

  async function saveNote(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!detail || !noteText.trim()) return;
    setBusy(true); setNotice("");
    const result = await addOutreachNote(detail.record.id, noteText);
    setBusy(false);
    if (!result.ok) { setNotice("Couldn’t save this private note. Try again."); return; }
    setNoteText("");
    const refreshed = await loadOutreachDetail(detail.record.id);
    if (refreshed.ok) setDetail({ record: refreshed.record, activities: refreshed.activities });
    setNotice("Private note saved.");
  }

  const notes = useMemo(() => detail?.activities.filter((item) => item.activity_type === "note") ?? [], [detail]);

  function selectRecord(id: string) {
    if (id === selectedId) return;
    const unsaved = Boolean(noteText.trim()) || Boolean(detail && (nextStatus !== detail.record.status || followUpDate !== (detail.record.next_follow_up_at?.slice(0, 10) ?? "")));
    if (unsaved && !window.confirm("Discard your unsaved status or note changes and open another outreach record?")) return;
    setNoteText(""); setSelectedId(id);
  }
  return <main className="rf-outreach">
    <header className="rf-outreach__header"><div><p className="rf-outreach__eyebrow">Workspace · Pipeline</p><h1>Outreach Tracker</h1><p>Track approved emails, record outcomes, and keep follow-ups in view.</p></div><div><a className="rf-outreach__primary" href="/api/outreach/export">Export CSV</a> <Link className="rf-outreach__primary" href="/email-studio">Open Email Studio <span aria-hidden="true">↗</span></Link></div></header>
    <section className="rf-outreach__stats" aria-label="Outreach overview">
    {[{ label: "Total outreach", value: stats?.total }, { label: "Drafts", value: stats?.drafts }, { label: "Sent", value: stats?.sent }, { label: "Replies", value: stats?.replies }, { label: "Follow-ups due", value: stats?.followUpsDue }].map((card) => <article key={card.label} className="rf-outreach__stat"><span>{card.label}</span><strong>{card.value ?? (loading ? "—" : statsError ? "—" : "0")}</strong></article>)}
    </section>
    {statsError && <p className="rf-outreach__error" role="alert">{statsError}</p>}
    <section className="rf-outreach__workspace">
      <aside className="rf-outreach__list" aria-label="Outreach records"><div className="rf-outreach__list-head"><div><p className="rf-outreach__eyebrow">Your activity</p><h2>Outreach <span>{stats?.total ?? ""}</span></h2></div></div>
        <label className="rf-outreach__sr" htmlFor="rf-outreach-search">Search by founder, startup or subject</label><input id="rf-outreach-search" type="search" placeholder="Search outreach" value={search} onChange={(e) => setSearch(e.target.value)} />
        <div className="rf-outreach__filters"><label><span className="rf-outreach__sr">Filter by status</span><select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}><option value="all">All statuses</option>{STATUS_LIST.map((value) => <option key={value} value={value}>{LABELS[value]}</option>)}</select></label><label><span className="rf-outreach__sr">Filter by follow-up date</span><select value={dueFilter} onChange={(e) => setDueFilter(e.target.value as typeof dueFilter)}><option value="all">All dates</option><option value="today">Due today</option><option value="overdue">Overdue</option></select></label><label><span className="rf-outreach__sr">Sort outreach</span><select value={sort} onChange={(e) => setSort(e.target.value as typeof sort)}><option value="updated_at">Latest activity</option><option value="created_at">Date created</option></select></label></div>
        {error && <div className="rf-outreach__error" role="alert"><p>{error}</p><button type="button" onClick={() => void reload()}>Retry</button></div>}
        {loading ? <p className="rf-outreach__empty" role="status">Loading outreach…</p> : error ? null : rows.length ? <><ul className="rf-outreach__records">{rows.map((row) => <li key={row.id}><button type="button" disabled={busy} className={`rf-outreach__record${selectedId === row.id ? " is-active" : ""}`} onClick={() => selectRecord(row.id)}><span className={`rf-outreach__badge rf-outreach__badge--${row.status}`}>{LABELS[row.status]}</span><strong>{row.subject || "Untitled email"}</strong><span>{row.founder_name || "Founder unavailable"}{row.startup_name ? ` · ${row.startup_name}` : ""}</span><small>Last activity {shortDate(row.updated_at)}</small><small>{row.sent_at ? `Sent ${shortDate(row.sent_at)}` : `Created ${shortDate(row.created_at)}`}</small>{row.next_follow_up_at && <small>Follow-up {shortDate(row.next_follow_up_at)}</small>}</button></li>)}</ul>{canLoadMore && <button className="rf-outreach__load-more" type="button" onClick={() => void loadMore()} disabled={loadingMore}>{loadingMore ? "Loading…" : "Load more"}</button>}</> : <div className="rf-outreach__empty"><span aria-hidden="true">↗</span><h3>No outreach records yet</h3><p>Add an approved email from Email Studio when you’re ready to track it. It will stay marked Approved until you personally send it.</p><Link href="/email-studio">Go to Email Studio</Link></div>}
      </aside>
      <section className="rf-outreach__detail" aria-label="Outreach details">
        {detailLoading ? <p className="rf-outreach__empty" role="status">Loading record…</p> : detailError ? <div className="rf-outreach__empty" role="alert"><p>{detailError}</p></div> : detail ? <>
          <div className="rf-outreach__detail-head"><div><p className="rf-outreach__eyebrow">Outreach record</p><h2>{detail.record.founder_name || "Founder unavailable"}</h2><p>{detail.record.founder_role ? `${detail.record.founder_role} · ` : ""}{detail.record.startup_name || "Startup unavailable"}{detail.record.startup_industry ? ` · ${detail.record.startup_industry}` : ""}</p>{detail.record.founder_id && detail.record.startup_id && <Link href={`/email-studio?founderId=${encodeURIComponent(detail.record.founder_id)}&startupId=${encodeURIComponent(detail.record.startup_id)}&purpose=followup`}>Draft a follow-up</Link>}</div><span className={`rf-outreach__badge rf-outreach__badge--${detail.record.status}`}>{LABELS[detail.record.status]}</span></div>
          <div className="rf-outreach__email"><div className="rf-outreach__email-meta"><div><span>To</span><strong>{detail.record.recipient_email || "Recipient not recorded"}</strong></div><div><span>Subject</span><strong>{detail.record.subject || "Subject not recorded"}</strong></div></div><p>{detail.record.body || "No email body is available."}</p><footer><span>Created {shortDate(detail.record.created_at)}</span><span>{detail.record.sent_at ? `Sent ${shortDate(detail.record.sent_at)}` : `Activity updated ${shortDate(detail.record.updated_at)}`}</span>{detail.record.replied_at && <span>Reply recorded {shortDate(detail.record.replied_at)}</span>}</footer></div>
          <div className="rf-outreach__update"><label>Status<select value={nextStatus} onChange={(e) => setNextStatus(e.target.value as OutreachStatus)}>{OUTREACH_TRANSITIONS[detail.record.status].map((status) => <option key={status} value={status}>{LABELS[status]}</option>)}</select></label><label>Next follow-up date<input type="date" value={followUpDate} onChange={(e) => setFollowUpDate(e.target.value)} /></label><button type="button" className="rf-outreach__primary" disabled={busy || (nextStatus === detail.record.status && (followUpDate || "") === (detail.record.next_follow_up_at?.slice(0, 10) ?? ""))} onClick={() => void saveStatus()}>{busy ? "Saving…" : "Save status"}</button>{detail.record.next_follow_up_at && <button type="button" className="rf-outreach__cancel-followup" disabled={busy} onClick={() => void cancelFollowUp()}>Cancel scheduled follow-up</button>}</div>
          {detail.record.status === "approved" && <p className="rf-outreach__hint">This email is approved and tracked. It has not been marked as sent.</p>}
          {notice && <p className="rf-outreach__notice" role="status">{notice}</p>}
          <section className="rf-outreach__notes"><div><p className="rf-outreach__eyebrow">Private notes</p><h3>Notes</h3></div><form onSubmit={(event) => void saveNote(event)}><label className="rf-outreach__sr" htmlFor="rf-outreach-note">Add a private note</label><textarea id="rf-outreach-note" maxLength={2000} placeholder="Record context for your next follow-up…" value={noteText} onChange={(e) => setNoteText(e.target.value)} /><button type="submit" disabled={busy || !noteText.trim()}>{busy ? "Saving…" : "Add note"}</button></form>{notes.length ? <ul>{notes.map((note) => <li key={note.id}><p>{note.note}</p><time dateTime={note.created_at}>{longDate(note.created_at)}</time></li>)}</ul> : <p className="rf-outreach__muted">Private notes you add will appear here.</p>}</section>
          <section className="rf-outreach__timeline"><p className="rf-outreach__eyebrow">Record history</p><h3>Activity</h3><ol>{detail.activities.map((item) => <li key={item.id}><i aria-hidden="true" /><div><strong>{item.activity_type === "created" ? "Added to tracker" : item.activity_type === "status_changed" ? `${LABELS[item.to_status as OutreachStatus] ?? item.to_status} status` : item.activity_type === "follow_up_set" ? "Follow-up updated" : "Private note added"}</strong>{item.activity_type === "status_changed" && <p>{LABELS[item.from_status as OutreachStatus] ?? item.from_status} → {LABELS[item.to_status as OutreachStatus] ?? item.to_status}</p>}{item.activity_type === "follow_up_set" && item.note && <p>{item.note}</p>}<time dateTime={item.created_at}>{longDate(item.created_at)}</time></div></li>)}</ol></section>
        </> : !loading && <div className="rf-outreach__detail-empty"><span aria-hidden="true">✳</span><h2>Select an outreach record</h2><p>Review the email, update its status, and keep private notes in one place.</p></div>}
      </section>
    </section>
  </main>;
}
