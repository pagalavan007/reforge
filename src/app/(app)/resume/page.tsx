import type { Metadata } from "next";
import { Suspense } from "react";
import { ProfileManagementPage } from "@/components/profile/ProfileManagementPage";

export const metadata: Metadata = { title: "My Resume — ReachForge", robots: { index: false, follow: false } };
export default function ResumePage() { return <Suspense fallback={<p role="status">Loading your resume…</p>}><ProfileManagementPage startAt="resume" /></Suspense>; }
