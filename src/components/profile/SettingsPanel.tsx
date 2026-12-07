"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

export function SettingsPanel({ email }: { email: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function signOut() {
    setBusy(true); setError("");
    const { error: signOutError } = await createClient().auth.signOut();
    setBusy(false);
    if (signOutError) { setError("We couldn’t sign you out. Check your connection and try again."); return; }
    router.replace("/login"); router.refresh();
  }
  return <main className="rf-settings"><header><p className="rf-settings__eyebrow">Workspace · Account</p><h1>Settings</h1><p>Manage the account controls ReachForge supports today.</p></header><section><div><h2>Sign-in and security</h2><p>Signed in as <strong>{email || "Email unavailable"}</strong></p></div><Link href="/forgot-password">Reset password</Link><button type="button" disabled={busy} onClick={() => void signOut()}>{busy ? "Signing out…" : "Sign out"}</button>{error && <p role="alert">{error}</p>}</section><section><div><h2>Profile and preferences</h2><p>Update your professional background, resume, and opportunity preferences.</p></div><Link href="/profile">Manage my profile</Link><Link href="/resume">Manage my resume</Link></section><section><div><h2>Email and outreach</h2><p>ReachForge saves drafts and tracks outreach you update manually. It does not send cold emails or collect delivery and reply events automatically.</p></div><Link href="/email-studio">Open Email Studio</Link><Link href="/outreach">Open Outreach Tracker</Link></section></main>;
}
