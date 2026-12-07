"use client";

import type { ReactNode } from "react";
import type { OnboardingData, ResumeFile } from "./onboarding-data";
import { formatBytes, normalizeUrl } from "./validation";

type ReviewStepProps = {
  resume: ResumeFile | null;
  /** True once the resume is already in the account; false while it is still waiting to upload. */
  resumeStored?: boolean;
  data: OnboardingData;
  /** Jumps back to a step (0 = resume, 1 = profile, 2 = preferences). Everything entered is kept. */
  onEdit: (stepIndex: number) => void;
};

function Section({ title, editLabel, onEdit, children }: { title: string; editLabel: string; onEdit: () => void; children: ReactNode }) {
  return (
    <section className="rf-ob__review-block" aria-label={title}>
      <header>
        <h3>{title}</h3>
        <button type="button" className="rf-auth__link rf-ob__action" onClick={onEdit} aria-label={editLabel}>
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

export function ReviewStep({ resume, resumeStored = false, data, onEdit }: ReviewStepProps) {
  const { profile: p, preferences: q } = data;
  return (
    <div className="rf-ob__review">
      <Section title="Resume" editLabel="Edit resume" onEdit={() => onEdit(0)}>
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

      <Section title="Professional profile" editLabel="Edit professional profile" onEdit={() => onEdit(1)}>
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

      <Section title="Career preferences" editLabel="Edit career preferences" onEdit={() => onEdit(2)}>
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
        <Row label="Career goals">
          <span className="rf-ob__prose">
            <Value text={q.goals} />
          </span>
        </Row>
      </Section>
    </div>
  );
}
