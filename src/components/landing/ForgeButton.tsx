import Link from "next/link";
import type { ReactNode } from "react";

type Variant = "primary" | "secondary" | "light" | "trial";
type Size = "md" | "lg";
type Icon = "arrow" | "down" | "none";

type ForgeButtonProps = {
  href: string;
  children: ReactNode;
  variant?: Variant;
  size?: Size;
  icon?: Icon;
  className?: string;
  magnetic?: boolean;
  onClick?: () => void;
};

export function Glyph({ kind }: { kind: "arrow" | "down" }) {
  return (
    <svg viewBox="0 0 16 16" width="14" height="14" fill="none" aria-hidden="true">
      <path
        d={kind === "arrow" ? "M2.5 8h10m0 0L8.5 4m4 4-4 4" : "M8 2.5v10m0 0L4 8.5m4 4 4-4"}
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/**
 * Pill button with a trailing disc. On hover the glyph slides out and a second
 * one slides in. Variants: primary (vermilion), secondary (outlined champagne),
 * light (champagne fill, used in the navbar).
 */
export function ForgeButton({
  href,
  children,
  variant = "primary",
  size = "md",
  icon = "none",
  className = "",
  magnetic = false,
  onClick,
}: ForgeButtonProps) {
  const classes = ["rf-btn", `rf-btn--${variant}`, `rf-btn--${size}`, icon === "none" ? "" : "has-disc", className]
    .filter(Boolean)
    .join(" ");

  return (
    <Link href={href} className={classes} onClick={onClick} data-magnetic={magnetic ? "" : undefined}>
      <span className="rf-btn__label">{children}</span>
      {icon !== "none" && (
        <span className={`rf-btn__disc rf-btn__disc--${icon}`} aria-hidden="true">
          <span className="rf-btn__glyph rf-btn__glyph--out">
            <Glyph kind={icon} />
          </span>
          <span className="rf-btn__glyph rf-btn__glyph--in">
            <Glyph kind={icon} />
          </span>
        </span>
      )}
    </Link>
  );
}
