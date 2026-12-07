import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { listSavedFounders } from "./actions";
import { SaveFounderButton } from "@/components/founders/SaveFounderButton";

export const metadata: Metadata = { title: "Saved Founders — ReachForge", robots: { index: false, follow: false } };

async function SavedFoundersContent() {
  await connection();
  const result = await listSavedFounders();
  return <>
    {!result.ok ? <p role="alert">Saved founders could not be loaded. Check that the bookmark migration is applied, then refresh.</p>
      : result.items.length ? <ul className="rf-disc__grid">{result.items.map((founder) => <li key={founder.id} className="rf-disc__grid-item"><article className="rf-disc__card"><h2><Link href={`/discover/${encodeURIComponent(founder.slug)}`}>{founder.full_name}</Link></h2><p>{[founder.city, founder.state].filter(Boolean).join(", ") || "Location not listed"}</p><SaveFounderButton founderId={founder.id} initialSaved /></article></li>)}</ul>
        : <p>You have not saved any founders yet. <Link href="/discover">Browse the directory</Link>.</p>}
  </>;
}

export default function SavedFoundersPage() {
  return <main className="rf-disc">
    <header><p className="rf-disc__eyebrow">Your workspace</p><h1>Saved founders</h1><p>Founders you bookmarked for later.</p></header>
    <Suspense fallback={<p role="status">Loading saved founders…</p>}>
      <SavedFoundersContent />
    </Suspense>
  </main>;
}
