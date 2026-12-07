/**
 * Dashboard view-models (Set 6B).
 *
 * Plain data and pure functions only: no React, no network. The page loads the signed-in person's own
 * data (see dashboard-loader.ts) and these helpers turn it into what the sections render.
 *
 * Nothing here is invented: a null count means "cannot be read yet", and profile completion is derived
 * only from saved profile fields.
 */
import { APP_NAV_ITEMS, type NavIconId } from "@/components/app-shell/nav-items";
import type { SavedProfile } from "@/components/onboarding/profile-storage";

/** A section is ready, has nothing it can show yet (its data isn't set up), or hit an error it can explain calmly. */
export type SectionState<T> =
  | { status: "ready"; data: T }
  | { status: "unavailable"; message: string }
  | { status: "error"; message: string };

/* ----------------------------------------------------------------- hrefs */

function navHref(id: NavIconId): string {
  return APP_NAV_ITEMS.find((item) => item.id === id)?.href ?? "/dashboard";
}

export const DASHBOARD_HREFS = {
  discover: navHref("discover"),
  emailStudio: navHref("email-studio"),
  outreach: navHref("outreach"),
  profile: navHref("profile"),
  resume: navHref("resume"),
} as const;

/* -------------------------------------------------------------- overview */

export type OverviewMetricId = "drafted" | "sent" | "replies" | "followUpsDue" | "savedFounders" | "discoveredFounderEmails";

/** A count, or null when it cannot be read yet (its table does not exist, or the read failed). Null is never shown as zero. */
export type DashboardStats = Record<OverviewMetricId, number | null>;

export type OverviewMetricDefinition = {
  id: OverviewMetricId;
  label: string;
  description: string;
  emptyNote: string;
  href: string;
  accent: string;
};

export const OVERVIEW_METRICS: readonly OverviewMetricDefinition[] = [
  {
    id: "drafted",
    label: "Outreach in Draft",
    description: "Tracked outreach records still marked Draft.",
    emptyNote: "Add an approved email to start tracking.",
    href: DASHBOARD_HREFS.outreach,
    accent: "#9a82e0",
  },
  {
    id: "sent",
    label: "Emails marked sent",
    description: "Outreach you manually marked Sent in the tracker.",
    emptyNote: "Nothing sent yet.",
    href: DASHBOARD_HREFS.outreach,
    accent: "#3fbf9e",
  },
  {
    id: "replies",
    label: "Replies recorded",
    description: "Outreach you manually marked Replied in the tracker.",
    emptyNote: "Replies will land here.",
    href: DASHBOARD_HREFS.outreach,
    accent: "#86a3f7",
  },
  { id: "followUpsDue", label: "Follow-ups due", description: "Outreach with a scheduled follow-up time that has arrived.", emptyNote: "No follow-ups are due.", href: DASHBOARD_HREFS.outreach, accent: "#e5a44e" },
  { id: "savedFounders", label: "Saved founders", description: "Founders you bookmarked for later.", emptyNote: "Save a founder from Discover.", href: "/saved-founders", accent: "#c57ecf" },
  { id: "discoveredFounderEmails", label: "Public emails discovered", description: "Publicly listed founder-associated addresses in your private discovery history.", emptyNote: "No public addresses saved yet.", href: DASHBOARD_HREFS.discover, accent: "#5ab2bf" },
] as const;

/* --------------------------------------------------------- recent outreach */

export type OutreachStatus = "drafted" | "approved" | "sent" | "replied" | "follow_up" | "closed" | "other";

export type RecentOutreachItem = {
  id: string;
  founderName: string | null;
  subject: string | null;
  status: OutreachStatus;
  /** ISO timestamp, or null when the record has no usable date. */
  occurredAt: string | null;
};

/* ------------------------------------------------------ profile completion */

export type SetupStep = {
  id: "resume" | "basics" | "education" | "skills" | "preferences";
  label: string;
  detail: string;
  done: boolean;
  href: string;
};

export type ProfileCompletion = {
  steps: SetupStep[];
  completed: number;
  total: number;
  percent: number;
  resumeName: string | null;
  isComplete: boolean;
};

function filled(value: string): boolean {
  return value.trim().length > 0;
}

function joinList(items: string[]): string {
  if (items.length <= 1) return items[0] ?? "";
  return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}

/**
 * Mirrors what the database requires before a profile may be marked complete
 * (see profiles_complete_requires_data), grouped into five human-sized steps.
 */
export function computeProfileCompletion(saved: SavedProfile): ProfileCompletion {
  const { profile, preferences } = saved.data;

  const missingEducation = (
    [
      ["college", profile.college],
      ["degree", profile.degree],
      ["branch", profile.branch],
      ["graduation year", profile.graduationYear],
    ] as const
  )
    .filter(([, value]) => !filled(value))
    .map(([label]) => label);

  const missingSkills: string[] = [];
  if (profile.skills.length === 0) missingSkills.push("a skill");
  if (profile.interests.length === 0) missingSkills.push("an interest");

  const missingPreferences = (
    [
      ["domains", preferences.domains],
      ["startup stages", preferences.stages],
      ["opportunity types", preferences.opportunities],
      ["work arrangements", preferences.arrangements],
    ] as const
  )
    .filter(([, list]) => list.length === 0)
    .map(([label]) => label);

  const steps: SetupStep[] = [
    {
      id: "resume",
      label: "Upload your resume",
      done: saved.resume !== null,
      detail: saved.resume
        ? `${saved.resume.name} is on file.`
        : "Add a PDF or DOCX so your emails can draw on your real experience.",
      href: DASHBOARD_HREFS.resume,
    },
    {
      id: "basics",
      label: "Add your name",
      done: filled(profile.fullName),
      detail: filled(profile.fullName) ? "Founders will know who is writing." : "Tell founders who is writing to them.",
      href: DASHBOARD_HREFS.profile,
    },
    {
      id: "education",
      label: "Fill in your education",
      done: missingEducation.length === 0,
      detail:
        missingEducation.length === 0
          ? "College, degree, branch and graduation year are saved."
          : `Still needed: ${joinList(missingEducation)}.`,
      href: DASHBOARD_HREFS.profile,
    },
    {
      id: "skills",
      label: "List skills and interests",
      done: missingSkills.length === 0,
      detail:
        missingSkills.length === 0
          ? "Your strengths are ready to match against founders."
          : `Add at least ${joinList(missingSkills)}.`,
      href: DASHBOARD_HREFS.profile,
    },
    {
      id: "preferences",
      label: "Set outreach preferences",
      done: missingPreferences.length === 0,
      detail:
        missingPreferences.length === 0
          ? "We know which founders to point you toward."
          : `Choose your ${joinList(missingPreferences)}.`,
      href: DASHBOARD_HREFS.profile,
    },
  ];

  const completed = steps.filter((step) => step.done).length;
  const total = steps.length;

  return {
    steps,
    completed,
    total,
    percent: Math.round((completed / total) * 100),
    resumeName: saved.resume?.name ?? null,
    isComplete: completed === total,
  };
}

/** First word of a full name, for the greeting. Returns null when there is nothing usable. */
export function firstNameOf(fullName: string): string | null {
  const first = fullName.trim().split(/\s+/)[0] ?? "";
  return first ? first.slice(0, 40) : null;
}
