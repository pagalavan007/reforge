import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { AUTH_ROUTES } from "@/components/auth/auth-routes";
import {
  DashboardSkeleton,
  OverviewCards,
  ProfileCompletion,
  QuickActions,
  RecentOutreach,
  WelcomeHeader,
  computeProfileCompletion,
  firstNameOf,
  loadDashboardData,
  type ProfileCompletionData,
  type SectionState,
} from "@/components/dashboard";
import { createClient } from "@/lib/supabase/server";
import { DashboardSection } from "@/components/dashboard/DashboardSection";
import { DiscoverResults } from "@/components/founders/DiscoverResults";
import { parseDiscoverParams } from "@/components/founders/discover-params.mjs";

export const metadata: Metadata = {
  title: "Dashboard — ReachForge",
  robots: { index: false, follow: false },
};

/**
 * Reads the session cookie and the person's own data, so it runs at request time inside Suspense
 * (the app uses cacheComponents). The (app) layout already turns signed-out visitors away; this is the
 * second line of defence, like the onboarding page.
 *
 * Every read runs as the signed-in person (anon key + their session, so Row Level Security applies) and is
 * also filtered by their user id. See components/dashboard/dashboard-queries.mjs.
 */
async function DashboardContent() {
  await connection();
  const supabase = await createClient();
  // getClaims() verifies the token's signature; it does not just trust the cookie.
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims || !claims.sub) redirect(AUTH_ROUTES.login);

  const dashboard = await loadDashboardData(supabase, claims.sub);
  // A read refused because the sign-in expired mid-request: send the person to sign in again.
  if (dashboard.sessionExpired) redirect(AUTH_ROUTES.login);

  // Signup metadata is user-editable, so it is only a fallback for the greeting.
  const meta = (claims as Record<string, unknown>).user_metadata;
  const metaName =
    typeof meta === "object" && meta !== null && typeof (meta as { full_name?: unknown }).full_name === "string"
      ? (meta as { full_name: string }).full_name
      : "";
  const loaded = dashboard.profile;
  const savedName = loaded.ok ? loaded.saved.data.profile.fullName : "";
  const firstName = firstNameOf(savedName) ?? firstNameOf(metaName);

  const profileState: SectionState<ProfileCompletionData> = loaded.ok
    ? { status: "ready", data: computeProfileCompletion(loaded.saved) }
    : { status: "error", message: loaded.message };
  const profileComplete = profileState.status === "ready" && profileState.data.isComplete;

  return (
    <div className="rf-dash">
      <WelcomeHeader firstName={firstName} />
      <OverviewCards state={dashboard.stats} />
      <DashboardSection index="02" id="recommendations" title="Recommended founders" link={{ href: "/discover", label: "Explore directory" }}>
        <DiscoverResults params={parseDiscoverParams({})} />
      </DashboardSection>
      <div className="rf-dash__split">
        <ProfileCompletion state={profileState} />
        <RecentOutreach state={dashboard.recent} />
      </div>
      <QuickActions profileComplete={profileComplete} />
    </div>
  );
}

export default function DashboardPage() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <DashboardContent />
    </Suspense>
  );
}
