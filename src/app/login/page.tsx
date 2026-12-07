import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthShell, ConfirmationNotice, LoginForm } from "@/components/auth";

export const metadata: Metadata = {
  title: "Sign in — ReachForge",
  description: "Sign in to ReachForge to continue your founder outreach.",
};

export default function LoginPage() {
  return (
    <AuthShell mode="login" title="Sign in" intro="Enter your details to pick up where you left off.">
      {/* Reads ?status= on the client so this page stays prerendered. */}
      <Suspense fallback={null}>
        <ConfirmationNotice />
      </Suspense>
      <LoginForm />
    </AuthShell>
  );
}
