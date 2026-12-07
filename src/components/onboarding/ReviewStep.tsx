"use client";

import type { ReactNode } from "react";
import type { OnboardingData, ResumeFile, StepId } from "./onboarding-data";
import type { Completeness } from "./profile-completeness";
import { formatBytes, normalizeUrl } from "./validation";

type ReviewStepProps = {
  resume: ResumeFile | null;
  /** True once the resume is already in the account; false while it is still waiting to upload. */
  resumeStored?: boolean;
  data: OnboardingData;
  /** Display-only reading of how much is filled in; leaves the summary out when absent. */
  completeness?: Completeness;
  /** Jumps back to a step (0 = resume, 1 = profile, 2 = preferences). Everything entered is kept. */
  onEdit: (stepIndex: number) => void;
};

const STEP_INDEX: Record<StepId, number> = { resume: 0, profile: 1, preferences: 2, review: 3 };

const RING_RADIUS = 30;
const RING_LENGTH = 2 * Math.PI * RING_RADIUS;

function Section({ index, title, editLabel, onEdit, children }: { index: string; title: string; editLabel: string; onEdit: () => void; children: ReactNode }) {
  return (
    <section className="rf-ob__review-block" aria-label={title}>
      <header>
        <span className="rf-ob__review-no" aria-hidden="true">
          {index}
        </span>
        <h3>{title}</h3>
        <button type="button" className="rf-ob__edit" onClick={onEdit} aria-label={editLabel}>
          <svg viewBox="0 0 16 16" width="13" height="13" fill="none" aria-hidden="true">
            <path d="m10.8 2.8 2.4 2.4M2.5 13.5l.6-2.9 7.7-7.8 2.4 2.4-7.8 7.7-2.9.6Z" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          Edit
        </button>
      </header>
      <dl>{children}</dl>
    </section>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="rf-ob__row">
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

function Value({ text }: { text: string }) {
  const value = text.trim();
  return value ? <>{value}</> : <span className="rf-ob__none">Not provided</span>;
}

function Link({ raw }: { raw: string }) {
  const value = raw.trim();
  if (!value) return <span className="rf-ob__none">Not provided</span>;
  return <>{normalizeUrl(value) ?? value}</>;
}

function Pills({ items }: { items: string[] }) {
  if (items.length === 0) return <span className="rf-ob__none">Not provided</span>;
  return (
    <ul className="rf-ob__pills">
      {items.map((item) => (
        <li key={item}>{item}</li>
      ))}
    </ul>
  );
}

function Summary({ completeness, onEdit }: { completeness: Completeness; onEdit: (stepIndex: number) => void }) {
  const { score, missing } = completeness;
  const next = missing.slice(0, 3);
  return (
    <section className="rf-ob__summary" aria-labelledby="rf-ob-summary-title">
      <div className="rf-ob__ring" role="img" aria-label={`Profile completeness: ${score} percent`}>
        <svg viewBox="0 0 72 72" width="72" height="72" fill="none" aria-hidden="true">
          <circle cx="36" cy="36" r={RING_RADIUS} className="rf-ob__ring-track" strokeWidth="3" />
          <circle
            cx="36"
            cy="36"
            r={RING_RADIUS}
            className="rf-ob__ring-fill"
            strokeWidth="3"
            strokeLinecap="round"
            strokeDasharray={RING_LENGTH}
            strokeDashoffset={RING_LENGTH * (1 - score / 100)}
            transform="rotate(-90 36 36)"
          />
        </svg>
        <span aria-hidden="true">{score}</span>
      </div>
      <div className="rf-ob__summary-copy">
        <h3 id="rf-ob-summary-title">{score >= 100 ? "Nothing left to add." : `Your profile is ${score}% complete.`}</h3>
        <p>
          {next.length === 0
            ? "Every detail is in. Read it through once, then finish."
            : "Everything required is in. These optional details give a founder more to go on:"}
        </p>
        {next.length > 0 && (
          <ul className="rf-ob__todo">
            {next.map((item) => (
              <li key={item.id}>
                <button type="button" onClick={() => onEdit(STEP_INDEX[item.step])}>
                  <span aria-hidden="true">+</span> {item.label}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

export function ReviewStep({ resume, resumeStored = false, data, completeness, onEdit }: ReviewStepProps) {
  const { profile: p, preferences: q } = data;
  return (
    <div className="rf-ob__review">
      {completeness && <Summary completeness={completeness} onEdit={onEdit} />}

      <Section index="01" title="Resume" editLabel="Edit resume" onEdit={() => onEdit(0)}>
        <Row label="File">
          {resume ? (
            <>
              {resume.name}
              <span className="rf-ob__sub">
                {formatBytes(resume.size)} · {resume.kind.toUpperCase()} · {resumeStored ? "saved to your account" : "uploads when you finish"}
              </span>
            </>
          ) : (
            <span className="rf-ob__none">Not added</span>
          )}
        </Row>
      </Section>

      <Section index="02" title="Professional profile" editLabel="Edit professional profile" onEdit={() => onEdit(1)}>
        <Row label="Full name">
          <Value text={p.fullName} />
        </Row>
        <Row label="Contact email"><Value text={p.contactEmail} /></Row>
        <Row label="Phone number"><Value text={p.phoneNumber} /></Row>
        <Row label="College / University">
          <Value text={p.college} />
        </Row>
        <Row label="Degree">
          <Value text={p.degree} />
        </Row>
        <Row label="Department / Branch">
          <Value text={p.branch} />
        </Row>
        <Row label="Graduation year">
          <Value text={p.graduationYear} />
        </Row>
        <Row label="Technical skills">
          <Pills items={p.skills} />
        </Row>
        <Row label="Areas of interest">
          <Pills items={p.interests} />
        </Row>
        <Row label="Projects"><Pills items={p.projects} /></Row>
        <Row label="Work experience and internships"><Pills items={p.workExperience} /></Row>
        <Row label="Experience">
          <span className="rf-ob__prose">
            <Value text={p.experience} />
          </span>
        </Row>
        <Row label="Portfolio">
          <Link raw={p.portfolioUrl} />
        </Row>
        <Row label="GitHub">
          <Link raw={p.githubUrl} />
        </Row>
        <Row label="LinkedIn">
          <Link raw={p.linkedinUrl} />
        </Row>
      </Section>

      <Section index="03" title="Career preferences" editLabel="Edit career preferences" onEdit={() => onEdit(2)}>
        <Row label="Preferred domains">
          <Pills items={q.domains} />
        </Row>
        <Row label="Startup stage">
          <Pills items={q.stages} />
        </Row>
        <Row label="Opportunity type">
          <Pills items={q.opportunities} />
        </Row>
        <Row label="Work arrangement">
          <Pills items={q.arrangements} />
        </Row>
        <Row label="Preferred locations">
          <Pills items={q.locations} />
        </Row>
        <Row label="Career goals">
          <span className="rf-ob__prose">
            <Value text={q.goals} />
          </span>
        </Row>
      </Section>
    </div>
  );
}
