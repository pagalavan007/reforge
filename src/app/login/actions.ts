"use server";

import { createClient } from "@/lib/supabase/server";

export async function postLoginDestination() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = typeof data?.claims?.sub === "string" ? data.claims.sub : "";
  if (!userId) return "/login";
  const { data: profile } = await supabase.from("profiles").select("onboarding_completed").eq("id", userId).maybeSingle();
  return profile?.onboarding_completed === true ? "/dashboard" : "/onboarding";
}
