export type NavIconId =
  | "dashboard"
  | "discover"
  | "saved"
  | "email-studio"
  | "outreach"
  | "profile"
  | "resume"
  | "settings";

export type AppNavItem = {
  id: NavIconId;
  label: string;
  href: string;
  description: string;
};

export const APP_NAV_ITEMS: readonly AppNavItem[] = [
  {
    id: "dashboard",
    label: "Dashboard",
    href: "/dashboard",
    description: "Your daily outreach overview and next steps.",
  },
  {
    id: "discover",
    label: "Discover Founders",
    href: "/discover",
    description: "Search and shortlist startup founders aligned with your profile.",
  },
  {
    id: "saved",
    label: "Saved Founders",
    href: "/saved-founders",
    description: "Return to founders you bookmarked for outreach.",
  },
  {
    id: "email-studio",
    label: "Email Studio",
    href: "/email-studio",
    description: "Draft and review founder outreach before you send it.",
  },
  {
    id: "outreach",
    label: "Outreach Tracker",
    href: "/outreach",
    description: "Track outreach statuses, follow-ups, and manually recorded replies.",
  },
  {
    id: "profile",
    label: "My Profile",
    href: "/profile",
    description: "Review and refine your background, skills, and preferences.",
  },
  {
    id: "resume",
    label: "My Resume",
    href: "/resume",
    description: "Manage your stored resume and extracted highlights.",
  },
  {
    id: "settings",
    label: "Settings",
    href: "/settings",
    description: "Manage account security and sign-in.",
  },
] as const;

export const NEW_OUTREACH_HREF = "/email-studio";
