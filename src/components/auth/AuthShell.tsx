import type { CSSProperties, ReactNode } from "react";
import Link from "next/link";
import { landingFontClassName } from "@/components/landing/fonts";
import { Logo } from "@/components/landing/Logo";
import { AUTH_ROUTES } from "./auth-routes";
import "@/components/landing/landing.css";
import "./auth.css";

type Mode = "login" | "signup" | "forgot" | "reset";

const STORY: Record<Mode, { eyebrow: string; steps?: { text: string; color: string }[] }> = {
  login: { eyebrow: "Welcome back" },
  forgot: { eyebrow: "Account recovery" },
  reset: { eyebrow: "Account recovery" },
  signup: {
    eyebrow: "Begin with your resume",
    steps: [
      { text: "Share your resume", color: "#3fbf9e" },
      { text: "Meet founders who fit", color: "#86a3f7" },
      { text: "Send emails that sound like you", color: "#e0875a" },
    ],
  },
};

type AuthShellProps = {
  mode: Mode;
  title: string;
  intro: string;
  children: ReactNode;
};

/**
 * One continuous hero scene, like the landing page: Palette A sky and horizon stretch edge
 * to edge (fixed, so they stay put while the form scrolls), the form sits centred in it in
 * Palette B type, and Palette C carries action (vermilion) and information (cobalt).
 */
export function AuthShell({ mode, title, intro, children }: AuthShellProps) {
  const story = STORY[mode];

  return (
    <div className={`rf-landing rf-auth ${landingFontClassName}`} data-mode={mode}>
      <div className="rf-auth__bg" aria-hidden="true">
        <div className="rf-auth__royal" />
        <div className="rf-auth__horizon" />
        <div className="rf-auth__orbit-wrap">
          <div className="rf-auth__orbit">
            <i />
            <i />
            <i />
          </div>
        </div>
        <div className="rf-auth__fade" />
        <div className="rf-grain" />
      </div>

      <header className="rf-auth__bar">
        <Logo />
        <Link href={AUTH_ROUTES.home} className="rf-auth__back">
          <svg viewBox="0 0 16 16" width="14" height="14" fill="none" aria-hidden="true">
            <path d="M13.5 8h-10m0 0 4-4m-4 4 4 4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          Back to home
        </Link>
      </header>

      <main className="rf-auth__main">
        <div className="rf-auth__content">
          <p className="rf-eyebrow rf-auth__eyebrow">
            <span />
            {story.eyebrow}
            <span />
          </p>
          <h1 className="rf-auth__title">{title}</h1>
          <p className="rf-auth__intro">{intro}</p>
          {children}
        </div>
      </main>

      <footer className="rf-auth__foot">
        {story.steps && (
          <ul className="rf-auth__steps">
            {story.steps.map((step) => (
              <li key={step.text} style={{ "--c": step.color } as CSSProperties}>
                {step.text}
              </li>
            ))}
          </ul>
        )}
        <p className="rf-auth__tag">Cold strategy. Burning ambition.</p>
      </footer>
    </div>
  );
}
