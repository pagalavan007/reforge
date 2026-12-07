/**
 * Navigation targets. Sections other than the hero ("Product") are built in
 * later sets, so these are in-page anchors / placeholders for now.
 */
export type NavLink = { label: string; href: string };

export const NAV_LINKS: NavLink[] = [
  { label: "Product", href: "#product" },
  { label: "How it works", href: "#how-it-works" },
  { label: "Features", href: "#features" },
  { label: "About", href: "#about" },
];

export const NAV_SIGN_IN: NavLink = { label: "Sign in", href: "/login" };
export const NAV_TRIAL: NavLink = { label: "Free trial", href: "/signup" };
