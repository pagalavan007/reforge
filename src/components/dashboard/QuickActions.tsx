import Link from "next/link";
import { NavIcon } from "@/components/app-shell/NavIcon";
import type { NavIconId } from "@/components/app-shell/nav-items";
import { ArrowIcon, DashboardSection } from "./DashboardSection";
import { DASHBOARD_HREFS } from "./dashboard-data";

type QuickActionsProps = {
  /** When the profile is already complete, the last action invites a review instead. */
  profileComplete: boolean;
};

type QuickAction = {
  id: string;
  icon: NavIconId;
  title: string;
  description: string;
  href: string;
};

export function QuickActions({ profileComplete }: QuickActionsProps) {
  const actions: QuickAction[] = [
    {
      id: "discover",
      icon: "discover",
      title: "Discover Founders",
      description: "Find founders who match your skills and goals.",
      href: DASHBOARD_HREFS.discover,
    },
    {
      id: "email",
      icon: "email-studio",
      title: "Create an Email",
      description: "Draft a personal note grounded in your resume.",
      href: DASHBOARD_HREFS.emailStudio,
    },
    {
      id: "tracker",
      icon: "outreach",
      title: "View Outreach Tracker",
      description: "Follow every message, reply and next step.",
      href: DASHBOARD_HREFS.outreach,
    },
    {
      id: "profile",
      icon: "profile",
      title: profileComplete ? "Review Profile" : "Complete Profile",
      description: profileComplete
        ? "Keep your background and preferences up to date."
        : "Finish setup so every email sounds like you.",
      href: DASHBOARD_HREFS.profile,
    },
  ];

  return (
    <DashboardSection index="04" id="actions" title="Quick actions">
      <ul className="rf-dash__actions">
        {actions.map((action) => (
          <li key={action.id}>
            <Link href={action.href} className="rf-dash__action">
              <span className="rf-dash__action-icon">
                <NavIcon id={action.icon} size={20} />
              </span>
              <div>
                <p className="rf-dash__action-title">{action.title}</p>
                <p className="rf-dash__action-desc">{action.description}</p>
              </div>
              <span className="rf-dash__action-arrow">
                <ArrowIcon />
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </DashboardSection>
  );
}
