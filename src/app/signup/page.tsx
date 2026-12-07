import type { Metadata } from "next";
import { AuthShell, SignupForm } from "@/components/auth";

export const metadata: Metadata = {
  title: "Create your account — ReachForge",
  description: "Create a ReachForge account to discover founders and write outreach that gets replies.",
};

export default function SignupPage() {
  return (
    <AuthShell mode="signup" title="Create your account" intro="A few details to begin.">
      <SignupForm />
    </AuthShell>
  );
}
