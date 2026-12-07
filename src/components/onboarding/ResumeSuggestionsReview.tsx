"use client";

import { useEffect, useMemo, useState } from "react";
import type { ProfileData } from "./onboarding-data";
import type { ResumeSuggestions } from "./resume-extractor.mjs";
import {
  SUGGESTION_LIST_LIMITS,
  parseSuggestionList,
  validateApprovedSuggestions,
  type SuggestionListKey,
} from "./suggestion-approval.mjs";

type Candidate = { key: keyof ProfileData; label: string; values: string[]; list: boolean };
export type PendingReviewState = { hasChecked: boolean; hasErrors: boolean };

type ResumeSuggestionsReviewProps = {
  suggestions: ResumeSuggestions;
  profile: ProfileData;
  onApply: (patch: Partial<ProfileData>) => void;
  onPendingChange?: (state: PendingReviewState) => void;
};

export function ResumeSuggestionsReview({ suggestions, profile, onApply, onPendingChange }: ResumeSuggestionsReviewProps) {
  const candidates = useMemo<Candidate[]>(
    () => [
      { key: "fullName", label: "Name", values: suggestions.fullName ? [suggestions.fullName] : [], list: false },
      { key: "contactEmail", label: "Contact email", values: suggestions.email ? [suggestions.email] : [], list: false },
      { key: "phoneNumber", label: "Phone number", values: suggestions.phone ? [suggestions.phone] : [], list: false },
      { key: "college", label: "Education institution", values: suggestions.college ? [suggestions.college] : [], list: false },
      { key: "degree", label: "Degree", values: suggestions.degree ? [suggestions.degree] : [], list: false },
      { key: "branch", label: "Department / field", values: suggestions.branch ? [suggestions.branch] : [], list: false },
      { key: "graduationYear", label: "Graduation year", values: suggestions.graduationYear ? [suggestions.graduationYear] : [], list: false },
      { key: "skills", label: "Technical skills", values: suggestions.skills, list: true },
      { key: "projects", label: "Projects", values: suggestions.projects, list: true },
      { key: "workExperience", label: "Work experience and internships", values: suggestions.workExperience, list: true },
      { key: "interests", label: "Professional interests", values: suggestions.interests, list: true },
      { key: "githubUrl", label: "GitHub profile", values: suggestions.githubUrl ? [suggestions.githubUrl] : [], list: false },
      { key: "linkedinUrl", label: "LinkedIn profile", values: suggestions.linkedinUrl ? [suggestions.linkedinUrl] : [], list: false },
    ],
    [suggestions],
  );

  const [edited, setEdited] = useState<Record<string, string>>({});
  const [approved, setApproved] = useState<Record<string, boolean>>({});
  const [submittedErrors, setSubmittedErrors] = useState<Partial<Record<keyof ProfileData, string>>>({});
  const [appliedNote, setAppliedNote] = useState<string | null>(null);

  const parseValues = (candidate: Candidate) => {
    const raw = edited[candidate.key] ?? candidate.values.join("\n");
    if (candidate.list) return parseSuggestionList(candidate.key as SuggestionListKey, raw);
    const trimmed = raw.trim();
    return trimmed ? [trimmed] : [];
  };

  const available = candidates.filter((candidate) => {
    const proposed = parseValues(candidate);
    const current = profile[candidate.key];
    if (Array.isArray(current)) {
      return proposed.some((value) => !current.some((item) => item.toLocaleLowerCase() === value.toLocaleLowerCase()));
    }
    return proposed.length > 0 && !String(current).trim();
  });

  const liveValidation = useMemo(
    () => validateApprovedSuggestions(profile, suggestions, edited, approved),
    [profile, suggestions, edited, approved],
  );

  const visibleErrors = useMemo(() => {
    const combined: Partial<Record<keyof ProfileData, string>> = {};
    for (const [key, msg] of Object.entries(submittedErrors)) {
      const k = key as keyof ProfileData;
      if (approved[k] && liveValidation.errors[k]) combined[k] = liveValidation.errors[k];
      else if (approved[k] && msg && liveValidation.errors[k]) combined[k] = msg;
    }
    // Also surface live errors immediately for any checked item that exceeds DB limits.
    for (const [key, msg] of Object.entries(liveValidation.errors)) {
      const k = key as keyof ProfileData;
      if (msg) combined[k] = msg;
    }
    return combined;
  }, [submittedErrors, liveValidation.errors, approved]);

  const hasChecked = available.some((candidate) => Boolean(approved[candidate.key]));
  const hasErrors = Object.values(visibleErrors).some(Boolean);

  useEffect(() => {
    onPendingChange?.({ hasChecked, hasErrors });
  }, [hasChecked, hasErrors, onPendingChange]);

  function applyApproved() {
    const result = validateApprovedSuggestions(profile, suggestions, edited, approved);
    if (!result.valid) {
      setSubmittedErrors(result.errors);
      setAppliedNote(null);
      return;
    }
    setSubmittedErrors({});
    onApply(result.patch);
    setApproved({});
    setAppliedNote("Selected suggestions applied to your profile.");
  }

  if (candidates.every((candidate) => candidate.values.length === 0)) {
    return (
      <p className="rf-ob__suggestions-note" role="status">
        Text was extracted, but no profile suggestions could be identified confidently. You can fill in your profile manually.
      </p>
    );
  }

  return (
    <section className="rf-ob__suggestions" aria-labelledby="rf-ob-suggestions-title">
      <div>
        <p className="rf-ob__group">Review extracted suggestions</p>
        <h3 id="rf-ob-suggestions-title">Nothing is added until you approve it</h3>
        <p className="rf-ob__suggestions-note">
          Resume text was processed on this device. Confirm or edit each suggestion. Existing profile values are kept; suggestions are offered only for empty fields (or as additions to lists).
        </p>
      </div>
      <div className="rf-ob__suggestions-list">
        {candidates.map((candidate) => {
          if (candidate.values.length === 0) return null;
          const current = profile[candidate.key];
          const locked = !Array.isArray(current) && Boolean(String(current).trim());
          const differing = Array.isArray(current)
            ? candidate.values.filter((value) => !current.some((item) => item.toLocaleLowerCase() === value.toLocaleLowerCase()))
            : candidate.values;
          const value = edited[candidate.key] ?? differing.join("\n");
          const fieldError = visibleErrors[candidate.key];
          const listCount = candidate.list ? liveValidation.listCounts[candidate.key as SuggestionListKey] : undefined;
          const listLimit = candidate.list ? SUGGESTION_LIST_LIMITS[candidate.key as SuggestionListKey] : undefined;
          const overLimit = listCount ? listCount.merged > listCount.maxItems || listCount.longestItem > listCount.maxItemLength : false;

          return (
            <div className={`rf-ob__suggestion${fieldError ? " has-error" : ""}`} key={candidate.key}>
              <label className="rf-ob__suggestion-check">
                <input
                  type="checkbox"
                  checked={Boolean(approved[candidate.key])}
                  disabled={locked || (differing.length === 0 && edited[candidate.key] === undefined)}
                  onChange={(event) => {
                    const checked = event.target.checked;
                    setAppliedNote(null);
                    setApproved((state) => ({ ...state, [candidate.key]: checked }));
                    if (!checked) {
                      setSubmittedErrors((prev) => {
                        const next = { ...prev };
                        delete next[candidate.key];
                        return next;
                      });
                    }
                  }}
                />
                <span>{candidate.label}</span>
              </label>
              {locked && (
                <p className="rf-ob__suggestion-existing">Current profile value (will not be replaced): {String(current)}</p>
              )}
              {candidate.list ? (
                <textarea
                  aria-label={`Edit suggested ${candidate.label.toLowerCase()}`}
                  aria-invalid={fieldError ? true : undefined}
                  value={value}
                  rows={Math.min(5, Math.max(2, value.split("\n").length))}
                  onChange={(event) => {
                    setAppliedNote(null);
                    setEdited((state) => ({ ...state, [candidate.key]: event.target.value }));
                  }}
                />
              ) : (
                <input
                  aria-label={`Edit suggested ${candidate.label.toLowerCase()}`}
                  aria-invalid={fieldError ? true : undefined}
                  value={value}
                  onChange={(event) => {
                    setAppliedNote(null);
                    setEdited((state) => ({ ...state, [candidate.key]: event.target.value }));
                  }}
                />
              )}
              {fieldError && (
                <p className="rf-field__error" role="alert">
                  {fieldError}
                </p>
              )}
              {candidate.list && listCount && listLimit && (
                <p className={`rf-ob__suggestion-hint${overLimit ? " is-over" : ""}`}>
                  {listLimit.newlineOnly ? "One item per line" : "One item per line or comma-separated"} ·{" "}
                  {listCount.merged}/{listCount.maxItems} total after adding (max {listCount.maxItemLength} chars each).
                </p>
              )}
            </div>
          );
        })}
      </div>

      {hasErrors && (
        <p className="rf-auth__notice rf-auth__notice--error" role="alert">
          Adjust the highlighted items above to stay within database limits, then apply again. Your checked selections are preserved.
        </p>
      )}
      {appliedNote && !hasErrors && (
        <p className="rf-auth__notice rf-auth__notice--success" role="status">
          {appliedNote}
        </p>
      )}

      <button
        type="button"
        className="rf-btn rf-btn--secondary rf-btn--md rf-ob__apply-suggestions"
        disabled={!hasChecked}
        onClick={applyApproved}
      >
        <span className="rf-btn__label">Apply selected suggestions to profile</span>
      </button>
      <p className="rf-ob__suggestions-note">
        Applied values remain editable in the Profile step and are saved only when you continue through onboarding.
      </p>
    </section>
  );
}
