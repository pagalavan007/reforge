import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthShell, ResetPasswordForm } from "@/components/auth";

export const metadata: Metadata = {
  title: "Choose a new password — ReachForge",
  description: "Set a new password for your ReachForge account.",
  robots: { index: false },
};

export default function ResetPasswordPage() {
  return (
    <AuthShell mode="reset" title="New password" intro="Choose a new password for your account.">
      {/* Reads ?status= on the client so this page stays prerendered. */}
      <Suspense fallback={null}>
        <ResetPasswordForm />
      </Suspense>
    </AuthShell>
  );
}
