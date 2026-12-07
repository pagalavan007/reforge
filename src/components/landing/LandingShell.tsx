import type { ReactNode } from "react";
import { landingFontClassName } from "./fonts";
import "./landing.css";

/** Applies landing fonts and palette tokens. Scoped to `.rf-landing`. */
export function LandingShell({ children }: { children: ReactNode }) {
  return <div className={`rf-landing ${landingFontClassName}`}>{children}</div>;
}
