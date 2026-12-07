import Link from "next/link";

/** Ring + ember: a simple mark that sits quietly beside an editorial wordmark. */
export function LogoMark({ size = 26 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 28 28"
      fill="none"
      aria-hidden="true"
      className="rf-logo__mark"
    >
      <circle cx="14" cy="14" r="10.5" stroke="currentColor" strokeWidth="1.2" />
      <path d="M9.5 18.5 14 8.5l4.5 10" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
      <circle className="rf-logo__ember" cx="22.4" cy="5.6" r="2.6" fill="#B85C38" />
    </svg>
  );
}

export function Logo({ href = "/" }: { href?: string }) {
  return (
    <Link href={href} className="rf-logo" aria-label="ReachForge home">
      <LogoMark />
      <span className="rf-logo__word">ReachForge</span>
    </Link>
  );
}
