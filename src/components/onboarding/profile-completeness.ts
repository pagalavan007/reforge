/**
 * Profile completeness: a display-only reading of how much of the profile is filled in.
 * Pure data in, plain numbers out (no React, no browser APIs, no network). It never gates saving or
 * navigation; validation.ts still owns what is required. The weights only describe how much each
 * answer adds to the picture a founder gets.
 */

import type { OnboardingData, ResumeFile, StepId } from "./onboarding-data";

export type CompletenessItem = {
  id: string;
  /** Short label, written as the thing to add (used in the review step's suggestions). */
  label: string;
  /** Points this answer is worth out of 100. */
  weight: number;
  done: boolean;
  /** The step where it can be added. */
  step: StepId;
};

export type Completeness = {
  /** 0 to 100, rounded. */
  score: number;
  items: CompletenessItem[];
  /** The unfinished items worth the most points first. */
  missing: CompletenessItem[];
};

const filled = (value: string) => value.trim().length > 0;

export function computeCompleteness(data: OnboardingData, resume: ResumeFile | null): Completeness {
  const { profile: p, preferences: q } = data;

  const items: CompletenessItem[] = [
    { id: "resume", label: "Add your resume", weight: 12, done: resume !== null, step: "resume" },

    { id: "name", label: "Add your full name", weight: 8, done: filled(p.fullName), step: "profile" },
    { id: "college", label: "Add your college", weight: 6, done: filled(p.college), step: "profile" },
    { id: "degree", label: "Add your degree", weight: 4, done: filled(p.degree), step: "profile" },
    { id: "branch", label: "Add your branch", weight: 4, done: filled(p.branch), step: "profile" },
    { id: "year", label: "Add your graduation year", weight: 4, done: filled(p.graduationYear), step: "profile" },

    { id: "skills", label: "List at least three skills", weight: 8, done: p.skills.length >= 3, step: "profile" },
    { id: "interests", label: "Name an area of interest", weight: 4, done: p.interests.length >= 1, step: "profile" },
    { id: "projects", label: "Describe a project", weight: 8, done: p.projects.length >= 1, step: "profile" },
    {
      id: "experience",
      label: "Add work experience or an internship",
      weight: 8,
      done: p.workExperience.length >= 1 || filled(p.experience),
      step: "profile",
    },

    { id: "github", label: "Link your GitHub", weight: 5, done: filled(p.githubUrl), step: "profile" },
    { id: "linkedin", label: "Link your LinkedIn", weight: 5, done: filled(p.linkedinUrl), step: "profile" },
    { id: "portfolio", label: "Link a portfolio", weight: 4, done: filled(p.portfolioUrl), step: "profile" },

    { id: "domains", label: "Pick your preferred domains", weight: 6, done: q.domains.length >= 1, step: "preferences" },
    { id: "stages", label: "Pick a startup stage", weight: 3, done: q.stages.length >= 1, step: "preferences" },
    { id: "opportunities", label: "Pick an opportunity type", weight: 3, done: q.opportunities.length >= 1, step: "preferences" },
    { id: "arrangements", label: "Pick a work arrangement", weight: 3, done: q.arrangements.length >= 1, step: "preferences" },
    { id: "locations", label: "Add a preferred location", weight: 2, done: q.locations.length >= 1, step: "preferences" },
    { id: "goals", label: "Write your career goals", weight: 3, done: filled(q.goals), step: "preferences" },
  ];

  const score = Math.round(items.reduce((sum, item) => sum + (item.done ? item.weight : 0), 0));
  const missing = items.filter((item) => !item.done).sort((a, b) => b.weight - a.weight);
  return { score, items, missing };
}
