import { NextResponse } from "next/server";
import { safeHttpUrl } from "@/components/founders/discover-format.mjs";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: Request) {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = typeof data?.claims?.sub === "string" ? data.claims.sub : "";
  if (!userId) return NextResponse.json({ ok: false, error: "Sign in to load discovered contacts." }, { status: 401, headers: { "Cache-Control": "no-store" } });
  const founderId = new URL(request.url).searchParams.get("founderId") ?? "";
  if (!/^[0-9a-f-]{36}$/i.test(founderId)) return NextResponse.json({ ok: false, error: "Founder selection is invalid." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  const { data: rows, error } = await supabase.from("founder_email_contacts").select("email,status,verification_status,source_url,discovered_at").eq("user_id", userId).eq("founder_id", founderId).eq("status", "DISCOVERED").order("discovered_at", { ascending: false }).limit(20);
  if (error || !Array.isArray(rows)) return NextResponse.json({ ok: false, error: "Discovered contacts are unavailable." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  const contacts = rows.filter((row) => typeof row.email === "string" && /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(row.email)).map((row) => ({ email: row.email, status: row.status, verificationStatus: row.verification_status, sourceUrl: safeHttpUrl(row.source_url) }));
  return NextResponse.json({ ok: true, contacts }, { headers: { "Cache-Control": "no-store" } });
}
