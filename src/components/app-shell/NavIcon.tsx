import type { NavIconId } from "./nav-items";

export function NavIcon({ id, size = 18 }: { id: NavIconId; size?: number }) {
  const props = {
    width: size,
    height: size,
    viewBox: "0 0 20 20",
    fill: "none",
    "aria-hidden": true as const,
    className: "rf-app-nav__icon",
  };

  switch (id) {
    case "dashboard":
      return (
        <svg {...props}>
          <rect x="2.75" y="2.75" width="6" height="6" rx="1.25" stroke="currentColor" strokeWidth="1.5" />
          <rect x="11.25" y="2.75" width="6" height="6" rx="1.25" stroke="currentColor" strokeWidth="1.5" />
          <rect x="2.75" y="11.25" width="6" height="6" rx="1.25" stroke="currentColor" strokeWidth="1.5" />
          <rect x="11.25" y="11.25" width="6" height="6" rx="1.25" stroke="currentColor" strokeWidth="1.5" />
        </svg>
      );
    case "discover":
      return (
        <svg {...props}>
          <circle cx="9.25" cy="9.25" r="5.75" stroke="currentColor" strokeWidth="1.5" />
          <path d="m13.5 13.5 3.75 3.75" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
          <circle cx="9.25" cy="9.25" r="1.5" fill="currentColor" />
        </svg>
      );
    case "saved":
      return <svg {...props}><path d="M5 3.25h10v14l-5-3.1-5 3.1v-14Z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" /></svg>;
    case "email-studio":
      return (
        <svg {...props}>
          <path
            d="M3 5.5A1.75 1.75 0 0 1 4.75 3.75h10.5A1.75 1.75 0 0 1 17 5.5v9a1.75 1.75 0 0 1-1.75 1.75H4.75A1.75 1.75 0 0 1 3 14.5v-9Z"
            stroke="currentColor"
            strokeWidth="1.5"
          />
          <path d="m3.75 6 6.25 4.5L16.25 6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case "outreach":
      return (
        <svg {...props}>
          <path d="M3.25 14.5 7.5 10l3.25 2.75L16.75 6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M13 6h3.75v3.75" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case "profile":
      return (
        <svg {...props}>
          <circle cx="10" cy="6.75" r="3.25" stroke="currentColor" strokeWidth="1.5" />
          <path d="M4 16.5c.85-2.75 3.2-4.25 6-4.25s5.15 1.5 6 4.25" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      );
    case "resume":
      return (
        <svg {...props}>
          <path
            d="M5.5 2.75h6l3.75 3.75v10.75a1 1 0 0 1-1 1H5.5a1 1 0 0 1-1-1V3.75a1 1 0 0 1 1-1Z"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <path d="M11.25 2.75v4h4M7.25 10.5h5.5M7.25 13.75h4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      );
    case "settings":
      return (
        <svg {...props}>
          <circle cx="10" cy="10" r="2.6" stroke="currentColor" strokeWidth="1.5" />
          <path
            d="M10 2.75v1.6M10 15.65v1.6M4.88 4.88l1.13 1.13M13.99 13.99l1.13 1.13M2.75 10h1.6M15.65 10h1.6M4.88 15.12l1.13-1.13M13.99 6.01l1.13-1.13"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
        </svg>
      );
  }
}
