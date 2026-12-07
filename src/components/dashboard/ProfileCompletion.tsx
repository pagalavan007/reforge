import Link from "next/link";
import { ArrowIcon, DashboardSection, SectionError } from "./DashboardSection";
import { DASHBOARD_HREFS, type ProfileCompletion as ProfileCompletionData, type SectionState } from "./dashboard-data";

type ProfileCompletionProps = {
  state: SectionState<ProfileCompletionData>;
};

function CheckIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path d="m3.5 8.5 3 3 6-7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function DocumentIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <path
        d="M5.5 2.75h6l3.75 3.75v10.75a1 1 0 0 1-1 1H5.5a1 1 0 0 1-1-1V3.75a1 1 0 0 1 1-1Z"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path d="M11.25 2.75v4h4M7.25 10.5h5.5M7.25 13.75h4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

export function ProfileCompletion({ state }: ProfileCompletionProps) {
  return (
    <DashboardSection index="02" id="profile" title="Profile setup">
      {state.status !== "ready" ? (
        <SectionError
          title="We couldn’t check your profile."
          message={state.message}
          action={{ href: DASHBOARD_HREFS.profile, label: "Open My Profile" }}
        />
      ) : (
        <ProfileCompletionBody completion={state.data} />
      )}
    </DashboardSection>
  );
}

function ProfileCompletionBody({ completion }: { completion: ProfileCompletionData }) {
  const { steps, completed, total, percent, resumeName, isComplete } = completion;
  const hasResume = resumeName !== null;

  return (
    <div className="rf-dash__panel">
      <div className="rf-dash__progress-head">
        <span className="rf-dash__percent">
          {percent}
          <small>%</small>
        </span>
        <p className="rf-dash__progress-count">
          {completed} of {total} steps done
        </p>
      </div>

      <div
        className="rf-dash__bar"
        role="progressbar"
        aria-label="Profile completion"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        aria-valuetext={`${completed} of ${total} setup steps complete`}
      >
        <div className={`rf-dash__bar-fill${isComplete ? " is-complete" : ""}`} style={{ width: `${percent}%` }} />
      </div>

      <div className={`rf-dash__resume${hasResume ? "" : " is-missing"}`}>
        <span className="rf-dash__resume-icon">
          <DocumentIcon />
        </span>
        <div className="rf-dash__resume-body">
          <p className="rf-dash__resume-title">Resume</p>
          <p className="rf-dash__resume-name">{hasResume ? resumeName : "No resume uploaded yet"}</p>
        </div>
      </div>

      <ul className="rf-dash__steps">
        {steps.map((step) => (
          <li key={step.id} className={`rf-dash__step${step.done ? " is-done" : ""}`}>
            <span className="rf-dash__step-mark" aria-hidden="true">
              {step.done && <CheckIcon />}
            </span>
            <div>
              <p className="rf-dash__step-label">
                {step.label}
                <span className="sr-only-status">{step.done ? " (done)" : " (to do)"}</span>
              </p>
              <p className="rf-dash__step-detail">{step.detail}</p>
            </div>
            {!step.done && (
              <Link href={step.href} className="rf-dash__step-link">
                Add
              </Link>
            )}
          </li>
        ))}
      </ul>

      {isComplete && <p className="rf-dash__note">Your profile is complete and ready to power your outreach.</p>}

      <div className="rf-dash__panel-actions">
        <Link href={DASHBOARD_HREFS.profile} className="rf-dash__text-link">
          <span>My Profile</span>
          <ArrowIcon />
        </Link>
        <Link href={DASHBOARD_HREFS.resume} className="rf-dash__text-link">
          <span>My Resume</span>
          <ArrowIcon />
        </Link>
      </div>
    </div>
  );
}
