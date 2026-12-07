import { Suspense, type ReactNode } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { AppShell, type AppShellUser } from "@/components/app-shell";
import { AUTH_ROUTES } from "@/components/auth/auth-routes";
import { landingFontClassName } from "@/components/landing/fonts";
import { createClient } from "@/lib/supabase/server";

function computeInitials(name: string, email: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0] ?? ""}${parts[parts.length - 1][0] ?? ""}`.toUpperCase();
  }
  if (parts.length === 1 && parts[0]) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  const emailLead = email.trim()[0];
  return emailLead ? emailLead.toUpperCase() : "RF";
}

async function AuthenticatedShellGate({ children }: { children: ReactNode }) {
  await connection();
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims || !claims.sub) redirect(AUTH_ROUTES.login);

  const userId = claims.sub;
  const email = typeof claims.email === "string" ? claims.email.trim() : "";

  const meta = (claims as Record<string, unknown>).user_metadata;
  const metaName =
    typeof meta === "object" && meta !== null && typeof (meta as { full_name?: unknown }).full_name === "string"
      ? (meta as { full_name: string }).full_name.replace(/\s+/g, " ").trim()
      : "";

  let profileName = "";
  try {
    const { data: profileRow } = await supabase
      .from("profiles")
      .select("full_name,onboarding_completed")
      .eq("id", userId)
      .maybeSingle();
    if (typeof profileRow?.full_name === "string") {
      profileName = profileRow.full_name.replace(/\s+/g, " ").trim();
    }
    if (profileRow && profileRow.onboarding_completed !== true) redirect("/onboarding");
  } catch {
    /* keep claims fallback if profiles query fails */
  }

  const emailLocal = email ? email.split("@")[0] ?? "" : "";
  const name = profileName || metaName || emailLocal || "Account";
  const user: AppShellUser = {
    name,
    email,
    initials: computeInitials(profileName || metaName, email),
  };

  return <AppShell user={user}>{children}</AppShell>;
}

export default function AuthenticatedAppLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense
      fallback={
        <div
          className={`rf-landing rf-app ${landingFontClassName}`}
          style={{ minHeight: "100svh", display: "grid", placeItems: "center", color: "rgba(233, 220, 203, 0.72)" }}
        >
          <p role="status">Loading workspace…</p>
        </div>
      }
    >
      <AuthenticatedShellGate>{children}</AuthenticatedShellGate>
    </Suspense>
  );
}
