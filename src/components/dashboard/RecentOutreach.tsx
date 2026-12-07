import Link from "next/link";
import { ArrowIcon, DashboardSection, SectionError } from "./DashboardSection";
import {
  DASHBOARD_HREFS,
  type OutreachStatus,
  type RecentOutreachItem,
  type SectionState,
} from "./dashboard-data";
import { NEW_OUTREACH_HREF } from "@/components/app-shell/nav-items";

type RecentOutreachProps = {
  state: SectionState<RecentOutreachItem[]>;
};

const STATUS_LABEL: Record<OutreachStatus, string> = {
  drafted: "Drafted",
  approved: "Approved",
  sent: "Sent",
  replied: "Replied",
  follow_up: "Follow-up",
  closed: "Closed",
  other: "Updated",
};

/** Date only, in UTC so the server and the browser always agree. */
function formatDate(iso: string | null): string | null {
  if (!iso) return null;
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
}

function EmptyIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <path
        d="M3 5.5A1.75 1.75 0 0 1 4.75 3.75h10.5A1.75 1.75 0 0 1 17 5.5v9a1.75 1.75 0 0 1-1.75 1.75H4.75A1.75 1.75 0 0 1 3 14.5v-9Z"
        stroke="currentColor"
        strokeWidth="1.4"
      />
      <path d="m3.75 6 6.25 4.5L16.25 6" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function EmptyPanel({ title, copy, showStart }: { title: string; copy: string; showStart: boolean }) {
  return (
    <div className="rf-dash__panel">
      <div className="rf-dash__empty">
        <span className="rf-dash__empty-icon">
          <EmptyIcon />
        </span>
        <h3 className="rf-dash__empty-title">{title}</h3>
        <p className="rf-dash__empty-copy">{copy}</p>
        <div className="rf-dash__empty-actions">
          {showStart && (
            <Link href={NEW_OUTREACH_HREF} className="rf-btn rf-btn--secondary rf-btn--md">
              <span className="rf-btn__label">Start your first outreach</span>
            </Link>
          )}
          <Link href={DASHBOARD_HREFS.outreach} className="rf-dash__text-link">
            <span>Open Outreach Tracker</span>
            <ArrowIcon />
          </Link>
        </div>
      </div>
    </div>
  );
}

export function RecentOutreach({ state }: RecentOutreachProps) {
  return (
    <DashboardSection
      index="03"
      id="recent"
      title="Recent outreach"
      link={{ href: DASHBOARD_HREFS.outreach, label: "Outreach Tracker" }}
    >
      {state.status === "error" ? (
        <SectionError
          title="We couldn’t load your recent outreach."
          message={state.message}
          action={{ href: DASHBOARD_HREFS.outreach, label: "Open Outreach Tracker" }}
        />
      ) : state.status === "unavailable" ? (
        <EmptyPanel title="Outreach history isn’t available yet" copy={state.message} showStart={false} />
      ) : state.data.length === 0 ? (
        <EmptyPanel
          title="No outreach yet"
          copy="Approved emails you add to Outreach appear here with their latest status, so you can see what needs attention next."
          showStart
        />
      ) : (
        <div className="rf-dash__panel">
          <ul className="rf-dash__recent">
            {state.data.map((item) => {
              const date = formatDate(item.occurredAt);
              return (
                <li key={item.id} className="rf-dash__recent-item">
                  <p className="rf-dash__recent-name">{item.founderName ?? "Unnamed founder"}</p>
                  <span className={`rf-dash__badge rf-dash__badge--${item.status}`}>{STATUS_LABEL[item.status]}</span>
                  <p className="rf-dash__recent-meta">{item.subject ?? "No subject"}</p>
                  {date && item.occurredAt ? (
                    <time className="rf-dash__recent-date" dateTime={item.occurredAt}>
                      {date}
                    </time>
                  ) : (
                    <span />
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </DashboardSection>
  );
}
