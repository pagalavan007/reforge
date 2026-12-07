import type { Metadata } from "next";
import { Suspense } from "react";
import { ProfileManagementPage } from "@/components/profile/ProfileManagementPage";

export const metadata: Metadata = { title: "My Profile — ReachForge", robots: { index: false, follow: false } };
export default function ProfilePage() { return <Suspense fallback={<p role="status">Loading your profile…</p>}><ProfileManagementPage startAt="profile" /></Suspense>; }
