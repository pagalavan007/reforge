import type { ReactNode } from "react";
import Link from "next/link";
import { landingFontClassName } from "@/components/landing/fonts";
import { Logo } from "@/components/landing/Logo";
import "@/components/landing/landing.css";
import "@/components/auth/auth.css";
import "./onboarding.css";

/**
 * Same scene as /login and /signup (royal sky, burnt-orange horizon, grain), so onboarding feels like
 * the next room in the same house. Fonts, tokens, logo and buttons all come from the landing system.
 */
export function OnboardingShell({ children, backHref = "/", backLabel = "Back to home" }: { children: ReactNode; backHref?: string; backLabel?: string }) {
  return (
    <div className={`rf-landing rf-auth rf-ob ${landingFontClassName}`}>
      <div className="rf-auth__bg" aria-hidden="true">
        <div className="rf-auth__royal" />
        <div className="rf-auth__horizon" />
        <div className="rf-auth__fade" />
        <div className="rf-grain" />
      </div>

      <header className="rf-auth__bar">
        <Logo />
        <Link href={backHref} className="rf-auth__back">
          <svg viewBox="0 0 16 16" width="14" height="14" fill="none" aria-hidden="true">
            <path d="M13.5 8h-10m0 0 4-4m-4 4 4 4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          {backLabel}
        </Link>
      </header>

      {children}
    </div>
  );
}
