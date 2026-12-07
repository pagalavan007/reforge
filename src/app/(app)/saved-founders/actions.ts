"use server";

import { createClient } from "@/lib/supabase/server";

async function session() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  return { supabase, userId: typeof data?.claims?.sub === "string" ? data.claims.sub : "" };
}

export async function toggleSavedFounder(founderId: string, saved: boolean) {
  const { supabase, userId } = await session();
  if (!userId) return { ok: false as const, kind: "session" as const };
  if (typeof founderId !== "string" || founderId.length > 80) return { ok: false as const, kind: "invalid" as const };
  if (saved) {
    const { error } = await supabase.from("saved_directory_founders").upsert({ user_id: userId, founder_id: founderId }, { onConflict: "user_id,founder_id", ignoreDuplicates: true });
    return error ? { ok: false as const, kind: "error" as const } : { ok: true as const, saved: true };
  }
  const { error } = await supabase.from("saved_directory_founders").delete().eq("user_id", userId).eq("founder_id", founderId);
  return error ? { ok: false as const, kind: "error" as const } : { ok: true as const, saved: false };
}

export async function getSavedFounderIds() {
  const { supabase, userId } = await session();
  if (!userId) return { ok: false as const, kind: "session" as const, ids: [] as string[] };
  const { data, error } = await supabase.from("saved_directory_founders").select("founder_id").eq("user_id", userId).order("created_at", { ascending: false }).limit(1000);
  if (error || !Array.isArray(data)) return { ok: false as const, kind: "error" as const, ids: [] as string[] };
  return { ok: true as const, ids: data.map((row) => row.founder_id).filter((id): id is string => typeof id === "string") };
}

export async function listSavedFounders() {
  const { supabase, userId } = await session();
  if (!userId) return { ok: false as const, kind: "session" as const, items: [] as Array<{ id: string; slug: string; full_name: string; city: string | null; state: string | null }> };
  const { data, error } = await supabase.from("saved_directory_founders")
    .select("founder_id,created_at,founder:directory_founders!inner(id,slug,full_name,city,state,verification_status)")
    .eq("user_id", userId).order("created_at", { ascending: false }).limit(1000);
  if (error || !Array.isArray(data)) return { ok: false as const, kind: "error" as const, items: [] };
  const items = data.map((row) => row.founder).filter((founder): founder is NonNullable<typeof founder> => Boolean(founder));
  return { ok: true as const, items };
}
