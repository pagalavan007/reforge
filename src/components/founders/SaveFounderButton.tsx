"use client";

import { useState } from "react";
import { toggleSavedFounder } from "@/app/(app)/saved-founders/actions";

export function SaveFounderButton({ founderId, initialSaved = false }: { founderId: string; initialSaved?: boolean }) {
  const [saved, setSaved] = useState(initialSaved);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  async function toggle() {
    setBusy(true); setMessage("");
    const result = await toggleSavedFounder(founderId, !saved);
    if (result.ok) setSaved(result.saved);
    else setMessage(result.kind === "session" ? "Sign in to save founders." : "Couldn’t update saved founders.");
    setBusy(false);
  }
  return <span><button type="button" className="rf-disc__inline-link" disabled={busy} aria-pressed={saved} onClick={() => void toggle()}>{busy ? "Saving…" : saved ? "Remove saved founder" : "Save founder"}</button>{message && <small role="status"> {message}</small>}</span>;
}
