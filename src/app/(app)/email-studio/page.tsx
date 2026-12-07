import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { backgroundFromSaved, scoreFounder } from "@/lib/matching/founder-match.mjs";
import { loadFounderBios } from "@/lib/matching/founder-bios.mjs";
import { loadProfile } from "@/components/onboarding/profile-storage";
import { getDirectoryFounder, searchDirectoryFounderCards } from "@/lib/directory/read";
import { createClient } from "@/lib/supabase/server";
import { safeHttpUrl } from "@/components/founders/discover-format.mjs";
import { EmailStudio, type FounderContext } from "@/components/email-studio/EmailStudio";
import type { DirectoryFounderCard } from "@/types/directory";

export const metadata: Metadata = { title: "Email Studio — ReachForge", robots: { index: false, follow: false } };

type RawParams = Record<string, string | string[] | undefined>;
type MatchableCard = DirectoryFounderCard & { founder_bio?: string | null };
const first = (value: string | string[] | undefined) => Array.isArray(value) ? value[0] ?? "" : value ?? "";

function contextFromCard(card: DirectoryFounderCard, reasons: string[] = []): FounderContext {
  return {
    founderId: card.founder_id, founderSlug: card.founder_slug, founderName: card.full_name,
    founderRole: card.role, founderLinkedin: safeHttpUrl(card.founder_linkedin_url),
    startupId: card.startup_id, startupSlug: card.startup_slug, startupName: card.startup_name,
    industry: [card.industry, card.sub_industry].filter(Boolean).join(" · ") || null,
    startupWebsite: safeHttpUrl(card.startup_website_url), reasons,
  };
}

function matchReasons(background: ReturnType<typeof backgroundFromSaved> | null, card: MatchableCard): string[] {
  if (!background) return [];
  const match = scoreFounder(background, card);
  return match.factors.filter((factor) => factor.status === "overlap")
    .flatMap((factor) => factor.overlaps.slice(0, 2).map((overlap) => `${factor.label}: ${overlap.text}`))
    .slice(0, 4);
}

async function EmailStudioContent({ searchParams }: { searchParams: Promise<RawParams> }) {
  // Auth token verification and the database reads below are specific to an incoming signed-in request.
  await connection();
  const raw = await searchParams;
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = typeof data?.claims?.sub === "string" ? data.claims.sub : "";
  if (!userId) redirect("/login");

  const [directoryResult, profileResult] = await Promise.all([
    searchDirectoryFounderCards({ limit: 100, offset: 0 }),
    loadProfile(supabase, userId),
  ]);
  const cards = directoryResult.ok ? directoryResult.data.items : [];
  const bios = cards.length ? await loadFounderBios(supabase as never, cards.map((card) => card.founder_id)) : { ok: true, bios: {} as Record<string, string | null> };
  const background = profileResult.ok ? backgroundFromSaved(profileResult.saved) : null;
  const contexts = cards.map((card) => {
    const matchable: MatchableCard = { ...card, founder_bio: bios.bios[card.founder_id] ?? null };
    return contextFromCard(matchable, matchReasons(background, matchable));
  });

  let requestedFounder = first(raw.founder);
  let requestedStartup = first(raw.startup);
  if (!requestedFounder && /^[0-9a-f-]{36}$/i.test(first(raw.founderId))) {
    const { data: founderRow } = await supabase.from("directory_founders").select("slug").eq("id", first(raw.founderId)).maybeSingle();
    if (typeof founderRow?.slug === "string") requestedFounder = founderRow.slug;
  }
  if (!requestedStartup && /^[0-9a-f-]{36}$/i.test(first(raw.startupId))) {
    const { data: startupRow } = await supabase.from("directory_startups").select("slug").eq("id", first(raw.startupId)).maybeSingle();
    if (typeof startupRow?.slug === "string") requestedStartup = startupRow.slug;
  }
  const requestedEmail = first(raw.email).trim().toLowerCase();
  let initialContext = contexts.find((item) => item.founderSlug === requestedFounder && (!requestedStartup || item.startupSlug === requestedStartup)) ?? null;
  // A shared /discover link can point past the first directory window. Resolve its founder directly.
  if (!initialContext && requestedFounder) {
    const founderResult = await getDirectoryFounder(requestedFounder);
    if (founderResult.ok && founderResult.data) {
      const founder = founderResult.data;
      const startup = founder.startups.find((item) => !requestedStartup || item.slug === requestedStartup);
      if (startup) {
        const fallbackCard = {
          founder_id: founder.id, founder_slug: founder.slug, full_name: founder.full_name,
          founder_linkedin_url: founder.linkedin_url, founder_verification_status: founder.verification_status,
          founder_bio: founder.bio, founder_city: founder.city, founder_state: founder.state,
          startup_id: startup.id, startup_slug: startup.slug, startup_name: startup.name, role: startup.role,
          industry: startup.industry, sub_industry: startup.sub_industry, startup_description: startup.description,
          startup_website_url: startup.website_url, startup_city: startup.city, startup_state: startup.state,
          link_verification_status: startup.link_verification_status,
          startup_verification_status: startup.verification_status,
        } as unknown as DirectoryFounderCard;
        initialContext = contextFromCard(fallbackCard, matchReasons(background, fallbackCard));
        contexts.unshift(initialContext);
      }
    }
  }

  // Only prefill an address that exists in this user's own saved, public DISCOVERED evidence.
  let initialRecipientEmail = "";
  let discoveredContacts: Array<{ email: string; status: string; verificationStatus: string; sourceUrl: string | null }> = [];
  if (requestedEmail && initialContext) {
    const { data: savedContacts } = await supabase.from("founder_email_contacts")
      .select("email,status,verification_status,source_url")
      .eq("user_id", userId).eq("founder_id", initialContext.founderId).eq("status", "DISCOVERED").order("discovered_at", { ascending: false }).limit(20);
    discoveredContacts = (savedContacts ?? []).filter((contact) => typeof contact.email === "string" && /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(contact.email)).map((contact) => ({ email: contact.email as string, status: String(contact.status), verificationStatus: String(contact.verification_status), sourceUrl: typeof contact.source_url === "string" ? safeHttpUrl(contact.source_url) : null }));
    const selected = discoveredContacts.find((contact) => contact.email === requestedEmail);
    if (selected) initialRecipientEmail = requestedEmail;
  }
  if (!requestedEmail && initialContext) {
    const { data: savedContacts } = await supabase.from("founder_email_contacts").select("email,status,verification_status,source_url").eq("user_id", userId).eq("founder_id", initialContext.founderId).eq("status", "DISCOVERED").order("discovered_at", { ascending: false }).limit(20);
    discoveredContacts = (savedContacts ?? []).filter((contact) => typeof contact.email === "string" && /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(contact.email)).map((contact) => ({ email: contact.email as string, status: String(contact.status), verificationStatus: String(contact.verification_status), sourceUrl: typeof contact.source_url === "string" ? safeHttpUrl(contact.source_url) : null }));
    initialRecipientEmail = discoveredContacts[0]?.email ?? "";
  }

  const returnCandidate = first(raw.returnTo);
  const returnTo = returnCandidate.startsWith("/discover") && !returnCandidate.startsWith("//") ? returnCandidate : "/discover";
  return <EmailStudio userId={userId} contexts={contexts} initialContext={initialContext} initialRecipientEmail={initialRecipientEmail} discoveredContacts={discoveredContacts} returnTo={returnTo} directoryReady={directoryResult.ok} />;
}

export default function EmailStudioPage({ searchParams }: { searchParams: Promise<RawParams> }) {
  return <Suspense fallback={<main className="rf-email"><p role="status">Loading Email Studio…</p></main>}><EmailStudioContent searchParams={searchParams} /></Suspense>;
}
