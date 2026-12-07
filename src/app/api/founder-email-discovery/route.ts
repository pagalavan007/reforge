import { NextResponse } from "next/server";
import { getDirectoryFounder } from "@/lib/directory/read";
import { sanitizeDiscoveryResult, isValidEmailSyntax } from "@/lib/founder-email-discovery/engine.mjs";
import { discoverOfficialEmails } from "@/lib/founder-email-discovery/service.mjs";
import { createClient } from "@/lib/supabase/server";

export const maxDuration = 30;

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const CACHE_MS = 24 * 60 * 60 * 1000;
const RATE_LIMIT_MS = 30 * 1000;

function response(body: Record<string, unknown>, status = 200) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } });
}

function failure(error: string, status: number, code: string) {
  return response({ ok: false, error, code }, status);
}

async function authenticatedClient() {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  const userId = typeof data?.claims?.sub === "string" ? data.claims.sub : "";
  return { supabase, userId, authError: error };
}

async function founderAndUser(supabase: Awaited<ReturnType<typeof createClient>>, userId: string, slug: string) {
  const founderResult = await getDirectoryFounder(slug);
  if (!founderResult.ok || !founderResult.data) return { error: failure("This founder could not be loaded from the directory.", 404, "founder_unavailable") };
  return { founder: founderResult.data, userId, supabase };
}

export async function GET(request: Request) {
  const { supabase, userId } = await authenticatedClient();
  if (!userId) return failure("Sign in to view your saved discovery results.", 401, "session_required");
  const slug = new URL(request.url).searchParams.get("founder") ?? "";
  if (!SLUG.test(slug)) return failure("The founder identifier is invalid.", 400, "invalid_founder");
  const context = await founderAndUser(supabase, userId, slug);
  if (context.error) return context.error;
  const { data, error } = await supabase.from("founder_email_discovery_runs")
    .select("id,status,results,notes,started_at,completed_at")
    .eq("user_id", userId).eq("founder_id", context.founder.id).neq("status", "running")
    .order("started_at", { ascending: false }).limit(20);
  if (error) return failure("Email discovery history is unavailable. Apply the founder email discovery migration, then retry.", 503, "storage_unavailable");
  const { data: contacts, error: contactsError } = await supabase.from("founder_email_contacts")
    .select("id,founder_id,startup_id,startup_slug,startup_name,email,status,verification_status,source_name,source_url,method,association,confidence,discovered_at,verification_at,notes")
    .eq("user_id", userId).eq("founder_id", context.founder.id).order("discovered_at", { ascending: false });
  if (contactsError) return failure("Saved contacts are unavailable. Apply the founder email discovery migration, then retry.", 503, "storage_unavailable");
  const contactResults = (contacts ?? []).map((item) => ({
    email: item.email, startupId: item.startup_id, startupSlug: item.startup_slug, startupName: item.startup_name,
    status: item.status, verificationStatus: item.verification_status, sourceName: item.source_name,
    sourceUrl: item.source_url, method: item.method, association: item.association,
    confidence: item.confidence, discoveredAt: item.discovered_at, verificationAt: item.verification_at, notes: item.notes,
  }));
  return response({ ok: true, runs: data ?? [], contacts: contactResults });
}

export async function POST(request: Request) {
  if (Number(request.headers.get("content-length") ?? 0) > 2000) return failure("The discovery request is too large.", 413, "request_too_large");
  let body: unknown;
  try {
    const raw = await request.text();
    if (raw.length > 2000) return failure("The discovery request is too large.", 413, "request_too_large");
    body = JSON.parse(raw);
  } catch { return failure("The discovery request is invalid.", 400, "invalid_json"); }
  if (!body || typeof body !== "object" || Array.isArray(body)) return failure("The discovery request is invalid.", 400, "invalid_json");
  const slug = (body as Record<string, unknown>).founderSlug;
  const force = (body as Record<string, unknown>).force === true;
  if (typeof slug !== "string" || !SLUG.test(slug)) return failure("The founder identifier is invalid.", 400, "invalid_founder");

  const { supabase, userId } = await authenticatedClient();
  if (!userId) return failure("Sign in to discover public contact details.", 401, "session_required");
  const context = await founderAndUser(supabase, userId, slug);
  if (context.error) return context.error;
  const { founder } = context;

  const { data: latest, error: recentError } = await supabase.from("founder_email_discovery_runs")
    .select("id,status,results,notes,started_at,completed_at")
    .eq("user_id", userId).eq("founder_id", founder.id)
    .order("started_at", { ascending: false }).limit(1).maybeSingle();
  if (recentError) return failure("Email discovery storage is unavailable. Apply the founder email discovery migration, then retry.", 503, "storage_unavailable");
  const latestTime = latest?.started_at ? Date.parse(latest.started_at) : 0;
  if (latest?.status === "running" && Date.now() - latestTime < 2 * 60 * 1000) {
    return response({ ok: false, error: "Discovery is already running for this founder.", code: "already_running" }, 409);
  }
  if (latest && Date.now() - latestTime < RATE_LIMIT_MS) {
    return response({ ok: false, error: "Please wait briefly before retrying this founder.", code: "rate_limited" }, 429);
  }
  if (latest?.status === "running") {
    await supabase.from("founder_email_discovery_runs")
      .update({ status: "failed", notes: "The previous discovery request timed out.", completed_at: new Date().toISOString() })
      .eq("id", latest.id).eq("user_id", userId);
  }
  if (!force && latest && latest.status !== "running" && Date.now() - latestTime < CACHE_MS) {
    return response({ ok: true, run: latest, cached: true });
  }
  const cutoff = new Date(Date.now() - RATE_LIMIT_MS).toISOString();
  const { data: recentUserRequest, error: rateError } = await supabase.from("founder_email_discovery_runs")
    .select("id").eq("user_id", userId).gte("started_at", cutoff).limit(1).maybeSingle();
  if (rateError) return failure("Email discovery storage is unavailable. Apply the founder email discovery migration, then retry.", 503, "storage_unavailable");
  if (recentUserRequest) return failure("Please wait briefly before starting another public website check.", 429, "rate_limited");

  const { data: run, error: insertError } = await supabase.from("founder_email_discovery_runs")
    .insert({ user_id: userId, founder_id: founder.id, status: "running", results: [] })
    .select("id,status,results,notes,started_at,completed_at").single();
  if (insertError || !run) {
    const code = insertError?.code === "23505" ? "already_running" : "storage_unavailable";
    return failure(code === "already_running" ? "Discovery is already running for this founder." : "Could not start discovery. Apply the founder email discovery migration and retry.", code === "already_running" ? 409 : 503, code);
  }

  let scanMetrics = { sitesChecked: 0, pagesAttempted: 0, pagesChecked: 0 };
  try {
    const eligibleStartups = founder.startups.filter((startup) => startup.verification_status === "verified" && typeof startup.website_url === "string").slice(0, 3);
    const scan = await discoverOfficialEmails({ startups: eligibleStartups, founderName: founder.full_name });
    scanMetrics = { sitesChecked: scan.sitesChecked, pagesAttempted: scan.pagesAttempted, pagesChecked: scan.pagesChecked };
    const safeResults = scan.results.map(sanitizeDiscoveryResult).filter((item): item is NonNullable<typeof item> => Boolean(item && isValidEmailSyntax(item.email))).slice(0, 20);
    if (safeResults.length) {
      const { error: contactsError } = await supabase.from("founder_email_contacts").upsert(
        safeResults.map((item) => ({
          user_id: userId, founder_id: founder.id, startup_id: item.startupId, startup_slug: item.startupSlug,
          startup_name: item.startupName, discovery_run_id: run.id, email: item.email, status: item.status,
          verification_status: item.verificationStatus, source_name: item.sourceName, source_url: item.sourceUrl,
          method: item.method, association: item.association, confidence: item.confidence,
          notes: item.notes, discovered_at: item.discoveredAt, verification_at: item.verificationAt,
        })),
        { onConflict: "user_id,founder_id,email_normalized" },
      );
      if (contactsError) {
        await supabase.from("founder_email_discovery_runs").update({ status: "failed", results: safeResults, notes: "Discovery completed, but deduplicated contacts could not be saved. Apply the latest migration and retry.", websites_checked: scanMetrics.sitesChecked, pages_attempted: scanMetrics.pagesAttempted, pages_checked: scanMetrics.pagesChecked, completed_at: new Date().toISOString() }).eq("id", run.id).eq("user_id", userId);
        return failure("Discovery completed, but contacts could not be saved. Apply the founder email discovery migration, then retry.", 503, "save_failed");
      }
    }
    const unavailable = safeResults.length === 0;
    const requestFailed = scan.sitesAttempted > 0 && scan.sitesChecked === 0 || scan.pagesAttempted > 0 && scan.pagesChecked === 0;
    const notes = requestFailed
      ? scan.warnings.join(" ").slice(0, 900) || "The verified public website could not be checked safely or reliably."
      : unavailable
      ? scan.warnings.join(" ").slice(0, 900) || (founder.startups.some((startup) => startup.verification_status === "verified" && startup.website_url)
        ? "No founder-associated professional email was found on the checked public startup pages."
        : "No verified startup website is available to check. Add or verify a public company website in the directory.")
      : scan.warnings.join(" ").slice(0, 900) || `Checked ${scan.pagesChecked} public page${scan.pagesChecked === 1 ? "" : "s"} on verified startup website${founder.startups.length === 1 ? "" : "s"}.`;
    const { data: saved, error: saveError } = await supabase.from("founder_email_discovery_runs")
      .update({ status: requestFailed ? "failed" : unavailable ? "unavailable" : "completed", results: safeResults, notes, websites_checked: scanMetrics.sitesChecked, pages_attempted: scanMetrics.pagesAttempted, pages_checked: scanMetrics.pagesChecked, completed_at: new Date().toISOString() })
      .eq("id", run.id).eq("user_id", userId)
      .select("id,status,results,notes,started_at,completed_at").single();
    if (saveError || !saved) return failure("Discovery finished, but the result could not be saved. Retry shortly.", 503, "save_failed");
    return response({ ok: true, run: saved, cached: false });
  } catch {
    const notes = "The public source could not be checked. The request timed out, DNS validation failed, or the website blocked access.";
    await supabase.from("founder_email_discovery_runs").update({ status: "failed", results: [], notes, websites_checked: scanMetrics.sitesChecked, pages_attempted: scanMetrics.pagesAttempted, pages_checked: scanMetrics.pagesChecked, completed_at: new Date().toISOString() }).eq("id", run.id).eq("user_id", userId);
    return response({ ok: false, error: notes, code: "discovery_failed" }, 502);
  }
}
