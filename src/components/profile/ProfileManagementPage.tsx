import { connection } from "next/server";
import { redirect } from "next/navigation";
import Link from "next/link";
import { OnboardingFlow } from "@/components/onboarding/OnboardingFlow";
import { OnboardingShell } from "@/components/onboarding/OnboardingShell";
import { loadProfile } from "@/components/onboarding/profile-storage";
import type { StepId } from "@/components/onboarding/onboarding-data";
import { createClient } from "@/lib/supabase/server";

export async function ProfileManagementPage({ startAt }: { startAt: StepId }) {
  await connection();
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims?.sub) redirect("/login");
  const userId = String(claims.sub);
  const loaded = await loadProfile(supabase, userId);
  if (!loaded.ok) return <OnboardingShell backHref="/dashboard" backLabel="Back to dashboard"><main className="rf-ob__main rf-ob__main--wait"><section className="rf-ob__panel"><h1 className="rf-ob__title">We couldn’t load your saved profile.</h1><p className="rf-ob__blurb" role="alert">{loaded.message}</p><Link href="/onboarding">Open profile setup</Link></section></main></OnboardingShell>;
  const metadata = (claims as Record<string, unknown>).user_metadata;
  const rawName = typeof metadata === "object" && metadata !== null && typeof (metadata as { full_name?: unknown }).full_name === "string" ? (metadata as { full_name: string }).full_name : "";
  const initialName = loaded.saved.data.profile.fullName || rawName.replace(/\s+/g, " ").trim().slice(0, 80);
  return <OnboardingShell backHref="/dashboard" backLabel="Back to dashboard"><OnboardingFlow userId={userId} saved={loaded.saved} extendedColumnsMissing={Boolean(loaded.extendedColumnsMissing)} initialName={initialName} currentYear={new Date().getFullYear()} startAt={startAt} mode="manage" /></OnboardingShell>;
}
