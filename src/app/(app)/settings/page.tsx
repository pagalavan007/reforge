import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { connection } from "next/server";
import { SettingsPanel } from "@/components/profile/SettingsPanel";
import "@/components/profile/settings.css";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Settings — ReachForge", robots: { index: false, follow: false } };
export default function SettingsPage() {
  return (
    <Suspense fallback={<SettingsLoading />}>
      <SettingsContent />
    </Suspense>
  );
}

async function SettingsContent() {
  await connection();
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims?.sub) redirect("/login");
  return <SettingsPanel email={typeof data.claims.email === "string" ? data.claims.email : ""} />;
}

function SettingsLoading() {
  return (
    <main className="rf-settings">
      <header>
        <p className="rf-settings__eyebrow">Workspace · Account</p>
        <h1>Settings</h1>
        <p>Loading your account settings…</p>
      </header>
      <section aria-label="Loading account settings" aria-busy="true">
        <p role="status">Checking your account…</p>
      </section>
    </main>
  );
}
