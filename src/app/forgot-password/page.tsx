import type { Metadata } from "next";
import { AuthShell, ForgotPasswordForm } from "@/components/auth";

export const metadata: Metadata = {
  title: "Reset your password — ReachForge",
  description: "Request a link to reset your ReachForge password.",
};

export default function ForgotPasswordPage() {
  return (
    <AuthShell
      mode="forgot"
      title="Reset password"
      intro="Enter the email you signed up with and we’ll send you a link to choose a new password."
    >
      <ForgotPasswordForm />
    </AuthShell>
  );
}
