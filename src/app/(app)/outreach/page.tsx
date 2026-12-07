import type { Metadata } from "next";
import { Suspense } from "react";
import { OutreachTracker } from "@/components/outreach/OutreachTracker";

export const metadata: Metadata = { title: "Outreach Tracker — ReachForge", robots: { index: false, follow: false } };

async function OutreachContent({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const requestedId = Array.isArray(params.record) ? params.record[0] : params.record;
  return <OutreachTracker initialRecordId={requestedId ?? ""} />;
}

export default function OutreachPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return <Suspense fallback={<main className="rf-outreach"><p role="status">Opening outreach…</p></main>}><OutreachContent searchParams={searchParams} /></Suspense>;
}
