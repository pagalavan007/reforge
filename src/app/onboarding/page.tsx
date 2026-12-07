import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { AUTH_ROUTES } from "@/components/auth/auth-routes";
import { OnboardingFlow, OnboardingShell } from "@/components/onboarding";
import { loadProfile } from "@/components/onboarding/profile-storage";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Set up your profile — ReachForge",
  description: "Tell ReachForge about your background and what you’re looking for.",
  robots: { index: false, follow: false },
};

/**
 * Second line of defence. The proxy already turns signed-out visitors away before this renders;
 * this check runs on the server too, so the page is protected even if the proxy rules change.
 * It reads the session cookie, so it must sit inside Suspense (the app uses cacheComponents).
 */
async function OnboardingGate() {
  // Everything below depends on who is asking (session, saved profile) and reads the clock, so it
  // must run at request time, never during prerendering.
  await connection();
  const supabase = await createClient();
  // getClaims() verifies the token's signature; it does not just trust the cookie.
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims || !claims.sub) redirect(AUTH_ROUTES.login);
  const userId = claims.sub;

  // Whatever this person has already saved (row security means only their own row can come back),
  // so an unfinished setup picks up where it stopped.
  const loaded = await loadProfile(supabase, userId);
  if (!loaded.ok) {
    return (
      <OnboardingShell>
        <main className="rf-ob__main rf-ob__main--wait">
          <section className="rf-ob__panel" aria-labelledby="rf-ob-load-error">
            <h2 id="rf-ob-load-error" className="rf-ob__title">
              We couldn’t load your setup.
            </h2>
            <p className="rf-ob__blurb" role="alert">
              {loaded.message}
            </p>
            <div className="rf-ob__nav">
              <span />
              <Link href={AUTH_ROUTES.onboarding} className="rf-auth__link">
                Try again
              </Link>
            </div>
          </section>
        </main>
      </OnboardingShell>
    );
  }

  // Prefill the name given at signup. user_metadata is user-editable, so it is only a convenience:
  // trimmed, length-limited, and the person can change it on the next screen.
  const meta = (claims as Record<string, unknown>).user_metadata;
  const rawName =
    typeof meta === "object" && meta !== null && typeof (meta as { full_name?: unknown }).full_name === "string"
      ? ((meta as { full_name: string }).full_name)
      : "";
  const initialName = rawName.replace(/\s+/g, " ").trim().slice(0, 80);

  // Read here (after the session check) so no client component has to read the clock while rendering.
  const currentYear = new Date().getFullYear();

  return (
    <OnboardingShell>
      <OnboardingFlow
        userId={userId}
        saved={loaded.saved}
        extendedColumnsMissing={Boolean(loaded.extendedColumnsMissing)}
        initialName={initialName}
        currentYear={currentYear}
      />
    </OnboardingShell>
  );
}

export default function OnboardingPage() {
  return (
    <Suspense
      fallback={
        <OnboardingShell>
          <main className="rf-ob__main rf-ob__main--wait">
            <p role="status">Loading your setup…</p>
          </main>
        </OnboardingShell>
      }
    >
      <OnboardingGate />
    </Suspense>
  );
}
