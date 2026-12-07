import { NextResponse } from "next/server";
import { listFounderCards } from "@/lib/directory/directory-core.mjs";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: Request) {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims?.sub) return NextResponse.json({ ok: false, error: "Sign in to search founders." }, { status: 401, headers: { "Cache-Control": "no-store" } });
  const url = new URL(request.url);
  const search = (url.searchParams.get("q") ?? "").trim().slice(0, 100);
  const offsetRaw = Number(url.searchParams.get("offset") ?? 0);
  const offset = Number.isInteger(offsetRaw) ? Math.max(0, Math.min(100000, offsetRaw)) : 0;
  if (search.length < 2) return NextResponse.json({ ok: true, items: [], total: 0 });
  const result = await listFounderCards(supabase, { search, limit: 20, offset });
  if (!result.ok) return NextResponse.json({ ok: false, error: "Founder search is temporarily unavailable." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  const items = result.data.items.map((card) => ({ founderId: card.founder_id, founderSlug: card.founder_slug, founderName: card.full_name, founderRole: card.role, founderLinkedin: card.founder_linkedin_url, startupId: card.startup_id, startupSlug: card.startup_slug, startupName: card.startup_name, industry: [card.industry, card.sub_industry].filter(Boolean).join(" · ") || null, startupWebsite: card.startup_website_url, reasons: [] }));
  return NextResponse.json({ ok: true, items, total: result.data.total }, { headers: { "Cache-Control": "no-store" } });
}
