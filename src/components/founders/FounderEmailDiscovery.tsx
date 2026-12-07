"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import type { DiscoveryResult } from "@/lib/founder-email-discovery/engine.mjs";

type Run = { id: string; status: "completed" | "unavailable" | "failed"; results: DiscoveryResult[]; notes: string | null; started_at: string; completed_at: string | null };
type ApiResponse = { ok: boolean; run?: Run | null; runs?: Run[]; contacts?: DiscoveryResult[]; error?: string; code?: string; cached?: boolean };

function label(status: DiscoveryResult["status"]) {
  return status === "DISCOVERED" ? "Publicly discovered" : status;
}

function confidenceLabel(value: string) {
  if (value === "higher_public_evidence") return "Stronger public association";
  if (value === "limited_public_evidence") return "Limited public association";
  return "Low confidence";
}

function dateLabel(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Date unavailable" : date.toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });
}

export function FounderEmailDiscovery({ founderSlug, founderName }: { founderSlug: string; founderName: string }) {
  const [run, setRun] = useState<Run | null>(null);
  const [history, setHistory] = useState<Run[]>([]);
  const [contacts, setContacts] = useState<DiscoveryResult[]>([]);
  const [loadingSaved, setLoadingSaved] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadSaved = useCallback(async (signal?: AbortSignal) => {
    try {
      const response = await fetch(`/api/founder-email-discovery?founder=${encodeURIComponent(founderSlug)}`, { cache: "no-store", signal });
      const data = await response.json() as ApiResponse;
      if (!response.ok || !data.ok) throw new Error(data.error || "Saved discovery is unavailable.");
      const runs = data.runs ?? [];
      setHistory(runs);
      setRun(runs[0] ?? null);
      setContacts(data.contacts ?? []);
      setError("");
    } catch (caught) {
      if (caught instanceof DOMException && caught.name === "AbortError") return;
      setError(caught instanceof Error ? caught.message : "Saved discovery is unavailable.");
    } finally {
      if (!signal?.aborted) setLoadingSaved(false);
    }
  }, [founderSlug]);

  useEffect(() => {
    const controller = new AbortController();
    void Promise.resolve().then(() => loadSaved(controller.signal));
    return () => controller.abort();
  }, [loadSaved]);

  async function discover(force: boolean) {
    if (loading) return;
    setLoading(true); setError(""); setNotice("");
    try {
      const response = await fetch("/api/founder-email-discovery", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ founderSlug, force }),
      });
      const data = await response.json() as ApiResponse;
      if (!response.ok || !data.ok) throw new Error(data.error || "Email discovery failed. Retry shortly.");
      setRun(data.run ?? null);
      setLoadingSaved(true);
      await loadSaved();
      setNotice(data.cached ? "Showing the saved result from the last 24 hours." : "Discovery result saved to your account.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Email discovery failed. Retry shortly.");
    } finally {
      setLoading(false);
    }
  }

  async function copyEmail(email: string) {
    try {
      await navigator.clipboard.writeText(email);
      setNotice("Email copied.");
    } catch {
      setError("Could not copy automatically. Select the email address and copy it.");
    }
  }

  const results = [...(contacts.length ? contacts : history.flatMap((entry) => entry.results ?? [])).reduce((map, item) => {
    if (!map.has(item.email)) map.set(item.email, item);
    return map;
  }, new Map<string, DiscoveryResult>()).values()];
  const hasResults = results.length > 0;

  return (
    <section className="rf-disc__panel rf-founder-email" aria-labelledby="rf-founder-email-title">
      <div className="rf-founder-email__head">
        <div>
          <p className="rf-disc__eyebrow">Founder contact</p>
          <h2 id="rf-founder-email-title" className="rf-disc__section-title">Professional email discovery</h2>
          <p className="rf-disc__muted">Checks public pages on verified startup websites. It does not check LinkedIn or send email.</p>
        </div>
        <button type="button" className="rf-founder-email__action" disabled={loading || loadingSaved} onClick={() => void discover(Boolean(run))}>
          {loading ? "Checking public pages…" : hasResults || run ? "Retry discovery" : "Find email"}
        </button>
      </div>

      {loadingSaved && <p className="rf-disc__muted" role="status">Loading saved discovery…</p>}
      {error && <p className="rf-founder-email__error" role="alert">{error}</p>}
      {notice && <p className="rf-disc__muted" role="status">{notice}</p>}

      {!loadingSaved && !run && !error && <p className="rf-founder-email__empty">No discovery has been run for {founderName} yet. Start a check to look for a publicly listed professional address.</p>}
      {!loading && run && !hasResults && run.status === "unavailable" && (
        <div className="rf-founder-email__empty"><strong>No public email found</strong><p>{run.notes || "No founder-associated professional email was found on the checked public pages."}</p><p>Manual drafting is still available in Email Studio.</p></div>
      )}
      {!loading && run && !hasResults && run.status === "failed" && <p className="rf-founder-email__error" role="alert">{run.notes || "The public source could not be checked."}</p>}
      {!loading && run?.status === "failed" && hasResults && <p className="rf-founder-email__error" role="status">The latest check failed. Older publicly discovered addresses remain below.</p>}

      {hasResults && run && (
        <>
          <p className="rf-disc__muted">Saved to your private founder contacts. Repeated findings update the same address and the scan history is retained.</p>
          {run.status === "unavailable" && <p className="rf-founder-email__empty" role="status">The latest check found no new address. Previously discovered contact details are retained below.</p>}
          <ul className="rf-founder-email__results">
            {results.map((item) => (
              <li key={`${item.email}:${item.sourceUrl}`} className="rf-founder-email__result">
                <div className="rf-founder-email__result-head">
                  <span className="rf-founder-email__address">{item.email}</span>
                  <span className="rf-founder-email__status">{label(item.status)} · {item.verificationStatus === "DOMAIN_VALID" ? "Domain MX available" : "Mailbox unverified"}</span>
                </div>
                <p>{item.notes}</p>
                <dl>{item.startupName && <div><dt>Startup</dt><dd>{item.startupName}</dd></div>}<div><dt>Source</dt><dd>{item.sourceName}</dd></div><div><dt>Method</dt><dd>Public official website page</dd></div><div><dt>Association</dt><dd>{item.association === "founder_mentioned_near_address" ? "Founder name appears near the address" : "Founder name appears in the address"}</dd></div><div><dt>Confidence</dt><dd>{confidenceLabel(item.confidence)}</dd></div><div><dt>Last found</dt><dd>{dateLabel(item.discoveredAt)}</dd></div>{item.verificationAt && <div><dt>Domain checked</dt><dd>{dateLabel(item.verificationAt)}</dd></div>}</dl>
                <div className="rf-founder-email__links">
                  <button type="button" onClick={() => void copyEmail(item.email)}>Copy email</button>
                  {item.sourceUrl && <a href={item.sourceUrl} target="_blank" rel="noopener noreferrer">View source<span className="rf-disc__sr"> (opens in a new tab)</span></a>}
                  {item.status === "DISCOVERED" && <Link href={`/email-studio?founder=${encodeURIComponent(founderSlug)}${item.startupSlug ? `&startup=${encodeURIComponent(item.startupSlug)}` : ""}&email=${encodeURIComponent(item.email)}`}>Use in Email Studio</Link>}
                </div>
              </li>
            ))}
          </ul>
          <p className="rf-founder-email__caveat">A public listing and MX records do not prove mailbox ownership or deliverability. Confirm the address before using it.</p>
        </>
      )}
    </section>
  );
}
