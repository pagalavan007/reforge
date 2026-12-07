import Link from "next/link";
import type { CSSProperties } from "react";
import { ArrowIcon, DashboardSection, SectionError } from "./DashboardSection";
import { OVERVIEW_METRICS, type DashboardStats, type SectionState } from "./dashboard-data";

type OverviewCardsProps = {
  state: SectionState<DashboardStats>;
};

export function OverviewCards({ state }: OverviewCardsProps) {
  return (
    <DashboardSection index="01" id="overview" title="Your outreach at a glance">
      {state.status !== "ready" ? (
        <SectionError
          title={state.status === "error" ? "We couldn’t load your outreach numbers." : "Outreach numbers aren’t available yet."}
          message={state.message}
          action={state.status === "error" ? { href: "/dashboard", label: "Try again" } : undefined}
        />
      ) : (
        <StatsGrid stats={state.data} />
      )}
    </DashboardSection>
  );
}

function StatsGrid({ stats }: { stats: DashboardStats }) {
  const anyUnavailable = OVERVIEW_METRICS.some((metric) => stats[metric.id] === null);
  return (
    <>
      <ul className="rf-dash__metrics">
        {OVERVIEW_METRICS.map((metric) => {
          const value = stats[metric.id];
          const unavailable = value === null;
          return (
            <li key={metric.id}>
              <Link
                href={metric.href}
                className={`rf-dash__metric${unavailable ? " is-unavailable" : ""}`}
                style={{ "--metric-accent": metric.accent } as CSSProperties}
              >
                <span className="rf-dash__metric-label">{metric.label}</span>
                <span className="rf-dash__metric-value">
                  {unavailable ? (
                    <>
                      <span aria-hidden="true">—</span>
                      <span className="sr-only-status">Not available</span>
                    </>
                  ) : (
                    value.toLocaleString("en-US")
                  )}
                </span>
                <p className="rf-dash__metric-desc">{metric.description}</p>
                <span className="rf-dash__metric-foot">
                  <span>{unavailable ? "Not available yet" : value === 0 ? metric.emptyNote : "View details"}</span>
                  <ArrowIcon size={13} />
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
      {anyUnavailable && (
        <p className="rf-dash__note">
          A dash means a metric isn’t tracked yet or couldn’t be loaded. Counts are never estimated.
        </p>
      )}
    </>
  );
}
