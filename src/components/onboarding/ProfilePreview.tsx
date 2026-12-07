import type { OnboardingData } from "./onboarding-data";
import type { Completeness } from "./profile-completeness";

type ProfilePreviewProps = {
  data: OnboardingData;
  completeness: Completeness;
};

function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "";
  const first = parts[0]?.[0] ?? "";
  const last = parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? "") : "";
  return (first + last).toUpperCase();
}

/**
 * A small live card in the progress rail: roughly what a founder sees first. It only reads what is
 * already in the form, so nothing here is saved or sent anywhere.
 */
export function ProfilePreview({ data, completeness }: ProfilePreviewProps) {
  const { profile: p, preferences: q } = data;
  const initials = initialsOf(p.fullName);
  const education = [p.degree.trim(), p.branch.trim()].filter(Boolean).join(" · ");
  const year = p.graduationYear.trim() ? `Class of ${p.graduationYear.trim()}` : "";
  const shownSkills = p.skills.slice(0, 4);
  const extraSkills = p.skills.length - shownSkills.length;
  const shownDomains = q.domains.slice(0, 2);
  const extraDomains = q.domains.length - shownDomains.length;

  return (
    <section className="rf-ob__preview" aria-labelledby="rf-ob-preview-title">
      <p id="rf-ob-preview-title" className="rf-ob__preview-eyebrow">
        How founders see you
      </p>

      <div className="rf-ob__card">
        <div className="rf-ob__card-head">
          <span className="rf-ob__mono" aria-hidden="true">
            {initials || <i />}
          </span>
          <div className="rf-ob__card-id">
            <p className={`rf-ob__card-name${p.fullName.trim() ? "" : " is-empty"}`}>{p.fullName.trim() || "Your name"}</p>
            <p className={`rf-ob__card-line${p.college.trim() ? "" : " is-empty"}`}>{p.college.trim() || "Your college"}</p>
          </div>
        </div>

        <p className={`rf-ob__card-edu${education || year ? "" : " is-empty"}`}>
          {education || year ? [education, year].filter(Boolean).join(" — ") : "Degree, branch and graduation year"}
        </p>

        <div className="rf-ob__card-tags" aria-label="Skills">
          {shownSkills.length > 0 ? (
            <>
              {shownSkills.map((skill) => (
                <span key={skill}>{skill}</span>
              ))}
              {extraSkills > 0 && <span className="rf-ob__card-more">+{extraSkills}</span>}
            </>
          ) : (
            <span className="rf-ob__card-ghost">Skills show up here</span>
          )}
        </div>

        {shownDomains.length > 0 && (
          <p className="rf-ob__card-looking">
            <span>Looking for</span>
            {shownDomains.join(", ")}
            {extraDomains > 0 ? ` +${extraDomains}` : ""}
          </p>
        )}
      </div>

      <div className="rf-ob__meter">
        <div className="rf-ob__meter-head">
          <span id="rf-ob-meter-label">Profile completeness</span>
          <span className="rf-ob__meter-value">{completeness.score}%</span>
        </div>
        <div
          className="rf-ob__meter-track"
          role="progressbar"
          aria-labelledby="rf-ob-meter-label"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={completeness.score}
        >
          <span style={{ transform: `scaleX(${completeness.score / 100})` }} />
        </div>
      </div>
    </section>
  );
}
