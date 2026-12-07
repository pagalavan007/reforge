"use client";

import { useEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent } from "react";
import { AUTH_ROUTES } from "@/components/auth/auth-routes";
import { SubmitButton } from "@/components/auth/SubmitButton";
import { ForgeButton } from "@/components/landing/ForgeButton";
import { createClient } from "@/lib/supabase/client";
import { PreferencesStep } from "./PreferencesStep";
import { ProfilePreview } from "./ProfilePreview";
import { ProfileStep } from "./ProfileStep";
import { ResumeStep, type ResumeSelection } from "./ResumeStep";
import type { PendingReviewState } from "./ResumeSuggestionsReview";
import { ReviewStep } from "./ReviewStep";
import type { ResumeSuggestions } from "./resume-extractor.mjs";
import {
  STEPS,
  type OnboardingData,
  type PreferencesData,
  type ProfileData,
  type ResumeFile,
  type StepId,
} from "./onboarding-data";
import { computeCompleteness } from "./profile-completeness";
import {
  completeOnboarding,
  describeStorageError,
  savePreferences,
  saveProfileDetails,
  saveResume,
  type SavedProfile,
} from "./profile-storage";
import {
  stepIsValid,
  validatePreferences,
  validateProfile,
  validateResume,
  type YearRange,
} from "./validation";

/** Focus order when a step is submitted with problems: the first invalid field gets focus. */
const PROFILE_ORDER: readonly (keyof ProfileData)[] = [
  "fullName", "contactEmail", "phoneNumber", "college", "degree", "branch", "graduationYear", "skills", "interests", "projects", "workExperience", "experience", "portfolioUrl", "githubUrl", "linkedinUrl",
];
const PREFERENCES_ORDER: readonly (keyof PreferencesData)[] = ["domains", "stages", "opportunities", "arrangements", "goals", "locations"];

function buildYearOptions(currentYear: number, range: YearRange): string[] {
  const years: string[] = [];
  for (let y = currentYear; y <= range.max; y++) years.push(String(y));
  for (let y = currentYear - 1; y >= range.min; y--) years.push(String(y));
  return years;
}

function focusField(name: string) {
  const el = document.querySelector<HTMLElement>(`[data-field="${name}"] :is(input, textarea, select, button)`);
  el?.focus();
}

/** Where to pick up: the first step whose saved answers are missing, or the review step when none are. */
function firstIncompleteIndex(resume: ResumeFile | null, data: OnboardingData, years: YearRange): number {
  for (let i = 0; i < STEPS.length - 1; i++) {
    const stepId = STEPS[i]?.id;
    if (stepId && !stepIsValid(stepId, { resume, data, years })) return i;
  }
  return STEPS.length - 1;
}

type Outcome = { ok: true; note?: string } | { ok: false; message: string };

type OnboardingFlowProps = {
  /** The signed-in person's id. Resume files are stored under it. */
  userId: string;
  /** What is already saved for this person (empty for a brand-new account). */
  saved: SavedProfile;
  /** True when the database only has Set 5B columns (Set 5C migration not yet applied). */
  extendedColumnsMissing?: boolean;
  /** Prefilled from the signup name when nothing is saved yet. */
  initialName: string;
  /** Computed on the server so the render never reads the clock itself. */
  currentYear: number;
  /** Starts the existing profile manager on a requested saved-data section. */
  startAt?: StepId;
  mode?: "setup" | "manage";
};

/**
 * The four onboarding steps. Everything lives in this component's state, so moving between steps,
 * failing validation, or failing to save never loses what was typed. Each step is saved to the
 * person's own profile row when they continue (so a half-finished setup can be resumed), and the
 * profile is marked complete only by the final step, after everything else has been saved.
 */
export function OnboardingFlow({ userId, saved, extendedColumnsMissing = false, initialName, currentYear, startAt, mode = "setup" }: OnboardingFlowProps) {
  const years = useMemo<YearRange>(() => ({ min: currentYear - 8, max: currentYear + 6 }), [currentYear]);
  const yearOptions = useMemo(() => buildYearOptions(currentYear, years), [currentYear, years]);

  // Saved answers win; the signup name only fills an empty name.
  const [initial] = useState(() => {
    const start: OnboardingData = {
      ...saved.data,
      profile: { ...saved.data.profile, fullName: saved.data.profile.fullName || initialName },
    };
    const requestedIndex = startAt ? STEPS.findIndex((step) => step.id === startAt) : -1;
    return { data: start, index: requestedIndex >= 0 ? requestedIndex : firstIncompleteIndex(saved.resume, start, years) };
  });

  const [index, setIndex] = useState(initial.index);
  const [maxReached, setMaxReached] = useState(initial.index);
  const [done, setDone] = useState(false);
  const [resume, setResume] = useState<ResumeSelection | null>(saved.resume ? { meta: saved.resume, file: null } : null);
  const [resumeRetryFile, setResumeRetryFile] = useState<File | null>(null);
  /** The resume that is in the account right now (null until one has been saved). */
  const [stored, setStored] = useState<ResumeFile | null>(saved.resume);
  const [checking, setChecking] = useState(false);
  const resumeExtractionFailedRef = useRef(false);
  const [resumeSuggestions, setResumeSuggestions] = useState<ResumeSuggestions | null>(null);
  const [resumeExtractionError, setResumeExtractionError] = useState<string | undefined>();
  const [pendingReview, setPendingReview] = useState<PendingReviewState>({ hasChecked: false, hasErrors: false });
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [savedNote, setSavedNote] = useState<string | null>(null);
  const [data, setData] = useState<OnboardingData>(initial.data);
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [attempted, setAttempted] = useState<Partial<Record<StepId, boolean>>>({});
  /** What was last saved (or loaded), as JSON. Used to know when leaving the page would lose work. */
  const [baseline, setBaseline] = useState(() => ({
    profile: JSON.stringify(initial.data.profile),
    preferences: JSON.stringify(initial.data.preferences),
  }));

  const headingRef = useRef<HTMLHeadingElement>(null);
  const shown = useRef({ index: initial.index, done: false });
  const pendingFocus = useRef<StepId | null>(null);
  /** State is async; this blocks a second save from starting before the first has finished. */
  const savingRef = useRef(false);

  const step = STEPS[index] ?? STEPS[0];
  const resumeMeta = resume?.meta ?? null;
  const ctx = useMemo(() => ({ resume: resumeMeta, data, years }), [resumeMeta, data, years]);
  /** Display-only: feeds the preview card and the review summary. It never blocks saving. */
  const completeness = useMemo(() => computeCompleteness(data, resumeMeta), [data, resumeMeta]);

  const resumeError = validateResume(resumeMeta);
  const profileErrors = useMemo(() => validateProfile(data.profile, years), [data.profile, years]);
  const preferenceErrors = useMemo(() => validatePreferences(data.preferences), [data.preferences]);

  /** Errors appear after a field was visited or after the step was submitted, never before. */
  function visible<T extends Partial<Record<string, string>>>(stepId: StepId, errors: T): T {
    const out: Partial<Record<string, string>> = {};
    for (const key of Object.keys(errors)) {
      if (attempted[stepId] || touched[key]) out[key] = errors[key];
    }
    return out as T;
  }

  const touch = (name: string) => setTouched((t) => (t[name] ? t : { ...t, [name]: true }));
  const setProfile = (patch: Partial<ProfileData>) => setData((d) => ({ ...d, profile: { ...d.profile, ...patch } }));
  const setPreferences = (patch: Partial<PreferencesData>) =>
    setData((d) => ({ ...d, preferences: { ...d.preferences, ...patch } }));

  function firstInvalidName(stepId: StepId): string | undefined {
    if (stepId === "resume") return resumeError ? "resume" : undefined;
    if (stepId === "profile") return PROFILE_ORDER.find((k) => profileErrors[k]);
    if (stepId === "preferences") return PREFERENCES_ORDER.find((k) => preferenceErrors[k]);
    return undefined;
  }

  function move(target: number, focusInvalidOf?: StepId) {
    pendingFocus.current = focusInvalidOf ?? null;
    setDone(false);
    setIndex(target);
    setMaxReached((m) => Math.max(m, target));
  }

  /* ------------------------------------------------------------- saving */

  /** Runs one save with the busy state, the error banner and the double-submit guard around it. */
  async function withSaving(task: () => Promise<Outcome>): Promise<boolean> {
    if (savingRef.current) return false;
    savingRef.current = true;
    setSaving(true);
    setSaveError(null);
    setSavedNote(null);
    try {
      const result = await task();
      if (!result.ok) {
        setSaveError(result.message);
        return false;
      }
      if (result.note) setSavedNote(result.note);
      return true;
    } catch (error) {
      setSaveError(describeStorageError(error));
      return false;
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  /** Saves one step's answers. Never marks anything complete: only the final step does that. */
  async function saveStep(stepId: StepId): Promise<Outcome> {
    const supabase = createClient();

    if (stepId === "resume") {
      if (!resume || !resume.file) return { ok: true }; // already in the account
      const result = await saveResume(supabase, userId, resume.file, resume.meta, stored);
      if (!result.ok) return result;
      setStored(resume.meta);
      setResume({ meta: resume.meta, file: null });
      return { ok: true, note: "Resume uploaded and saved." };
    }

    if (stepId === "profile") {
      const json = JSON.stringify(data.profile);
      const result = await saveProfileDetails(supabase, userId, data.profile);
      if (!result.ok) return result;
      setBaseline((b) => ({ ...b, profile: json }));
      return { ok: true, note: "Profile saved." };
    }

    if (stepId === "preferences") {
      const json = JSON.stringify(data.preferences);
      const result = await savePreferences(supabase, userId, data.preferences);
      if (!result.ok) return result;
      setBaseline((b) => ({ ...b, preferences: json }));
      return { ok: true, note: "Career preferences saved." };
    }

    return { ok: true };
  }

  /** Saves every step from the current one up to (not including) `target`. */
  function saveThrough(target: number): Promise<boolean> {
    return withSaving(async () => {
      let note: string | undefined;
      for (let i = index; i < target; i++) {
        const stepId = STEPS[i]?.id;
        if (!stepId) continue;
        const result = await saveStep(stepId);
        if (!result.ok) return result;
        note = result.note ?? note;
      }
      return { ok: true, note };
    });
  }

  /* --------------------------------------------------------- navigation */

  function checkResumeGate(): boolean {
    if (checking) {
      setSaveError("Please wait for resume text extraction to finish.");
      return false;
    }
    if (resumeExtractionFailedRef.current) {
      setAttempted((a) => ({ ...a, resume: true }));
      setSaveError(
        "Resume text extraction failed. Retry extraction, replace the file, or click “Continue without suggestions” to proceed.",
      );
      document.querySelector<HTMLElement>('[data-retry-extraction="true"]')?.focus();
      return false;
    }
    if (pendingReview.hasErrors) {
      setSaveError("Resolve the highlighted limits in your selected resume suggestions before continuing.");
      return false;
    }
    if (pendingReview.hasChecked) {
      setSaveError(
        "You have checked resume suggestions that haven’t been applied yet. Click “Apply selected suggestions to profile” or uncheck them to continue.",
      );
      return false;
    }
    return true;
  }

  /** Going back is always free. Going forward needs every step on the way to be valid, and saved. */
  async function goTo(target: number) {
    if (savingRef.current) return;
    if (target === index && !done) return;
    if (target < index) {
      setSaveError(null);
      return move(target);
    }
    if (index === 0 && target > index && !checkResumeGate()) return;
    setSaveError(null);
    for (let i = index; i < target; i++) {
      const stepId = STEPS[i]?.id;
      if (stepId && !stepIsValid(stepId, ctx)) {
        setAttempted((a) => ({ ...a, [stepId]: true }));
        if (i === index) {
          const name = firstInvalidName(stepId);
          if (name) focusField(name);
        } else {
          move(i, stepId);
        }
        return;
      }
    }
    if (target > index && !(await saveThrough(target))) return; // stay here; the banner says why
    move(target);
  }

  async function finish() {
    if (savingRef.current) return;
    for (let i = 0; i < STEPS.length - 1; i++) {
      const stepId = STEPS[i]?.id;
      if (stepId && !stepIsValid(stepId, ctx)) {
        setAttempted((a) => ({ ...a, [stepId]: true }));
        move(i, stepId);
        return;
      }
    }
    if (!resumeMeta) return;

    const profileJson = JSON.stringify(data.profile);
    const preferencesJson = JSON.stringify(data.preferences);
    const ok = await withSaving(() =>
      completeOnboarding(createClient(), userId, data, resumeMeta, resume?.file ?? null, stored),
    );
    if (!ok) return;

    setStored(resumeMeta);
    setResume({ meta: resumeMeta, file: null });
    setBaseline({ profile: profileJson, preferences: preferencesJson });
    setSavedNote(null);
    setDone(true);
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (savingRef.current) return;
    if (step.id === "resume" && !checkResumeGate()) return;
    if (step.id === "review") void finish();
    else void goTo(index + 1);
  }

  // After a step changes, send focus to its heading (or to the first invalid field we jumped to).
  useEffect(() => {
    // Only react to a real change of step, not to the first render (or a StrictMode re-run).
    if (shown.current.index === index && shown.current.done === done) return;
    shown.current = { index, done };
    const stepId = pendingFocus.current;
    pendingFocus.current = null;
    const name = stepId ? firstInvalidName(stepId) : undefined;
    if (name) focusField(name);
    else headingRef.current?.focus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index, done]);

  // Warn before a refresh or tab close throws away anything that has not been saved yet.
  const dirty = useMemo(
    () =>
      (resume !== null && resume.file !== null) ||
      JSON.stringify(data.profile) !== baseline.profile ||
      JSON.stringify(data.preferences) !== baseline.preferences,
    [resume, data, baseline],
  );
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const isComplete = (i: number) => {
    const stepId = STEPS[i]?.id;
    if (!stepId) return false;
    if (done) return true;
    if (stepId === "review") return false;
    return i <= maxReached && i !== index && stepIsValid(stepId, ctx);
  };

  const firstName = data.profile.fullName.trim().split(/\s+/)[0] ?? "";
  const isReview = step.id === "review";

  return (
    <main className="rf-ob__main">
      <aside className="rf-ob__rail">
        <div className="rf-ob__intro">
          <p className="rf-eyebrow rf-ob__eyebrow">
            {mode === "manage" ? "Your account" : "Getting started"}
            <span />
          </p>
          <h1 className="rf-ob__headline">
            {mode === "manage" ? <>Your <span className="rf-ob__accent">founder profile.</span></> : <>Let’s build your <span className="rf-ob__accent">founder profile.</span></>}
          </h1>
          <p className="rf-ob__lede">{mode === "manage" ? "Update your saved resume, professional details, and career preferences." : "Four short steps. Your answers shape which founders we show you and how your outreach sounds."}</p>
        </div>

        <nav className="rf-ob__progress" aria-label="Onboarding progress">
          <p className="rf-ob__count">
            Step {done ? STEPS.length : index + 1} of {STEPS.length}
          </p>
          <ol className="rf-ob__steps" style={{ "--rf-fill": done ? 1 : index / (STEPS.length - 1) } as CSSProperties}>
            {STEPS.map((s, i) => {
              const complete = isComplete(i);
              const current = i === index && !done;
              return (
                <li key={s.id} className={`rf-ob__step${current ? " is-current" : ""}${complete ? " is-complete" : ""}`}>
                  <button type="button" onClick={() => void goTo(i)} aria-current={current ? "step" : undefined}>
                    <span className="rf-ob__num" aria-hidden="true">
                      {complete ? (
                        <svg viewBox="0 0 16 16" width="13" height="13" fill="none">
                          <path d="m3.5 8.5 3 3 6-7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                      ) : (
                        `0${i + 1}`
                      )}
                    </span>
                    <span className="rf-ob__step-label">
                      <span className="rf-ob__step-name">
                        {s.label}
                        {complete && <span className="rf-ob__sr"> (complete)</span>}
                      </span>
                      <span className="rf-ob__step-note" aria-hidden="true">
                        {complete ? "Done" : current ? "In progress" : "Up next"}
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
        </nav>

        <ProfilePreview data={data} completeness={completeness} />
      </aside>

      {done ? (
        <section className="rf-ob__panel rf-ob__panel--done" aria-labelledby="rf-ob-heading">
          <div className="rf-ob__seal" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="26" height="26" fill="none">
              <path d="m5 12.5 4.5 4.5L19 7.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </div>
          <h2 id="rf-ob-heading" ref={headingRef} tabIndex={-1} className="rf-ob__title">
            {firstName ? `You’re all set, ${firstName}.` : "You’re all set."}
          </h2>
          <p className="rf-ob__blurb" role="status">
            {mode === "manage" ? "Your profile, career preferences and resume are saved." : "Your profile, career preferences and resume are saved to your account. Your dashboard is next."}
          </p>
          <ul className="rf-ob__saved">
            {["Resume on file", "Professional profile", "Career preferences"].map((item) => (
              <li key={item}>
                <svg viewBox="0 0 16 16" width="14" height="14" fill="none" aria-hidden="true">
                  <path d="m3.5 8.5 3 3 6-7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                {item}
              </li>
            ))}
          </ul>
          <div className="rf-ob__nav">
            <button type="button" className="rf-btn rf-btn--secondary rf-btn--lg rf-ob__back" onClick={() => move(STEPS.length - 1)}>
              <span className="rf-btn__label">Back to review</span>
            </button>
            <ForgeButton href={mode === "manage" ? "/dashboard" : AUTH_ROUTES.dashboard} size="lg" icon="arrow">
              {mode === "manage" ? "Back to dashboard" : "Go to dashboard"}
            </ForgeButton>
          </div>
        </section>
      ) : (
        <section className="rf-ob__panel" aria-labelledby="rf-ob-heading">
          <p className="rf-ob__kicker">
            0{index + 1} <span aria-hidden="true">/</span> 0{STEPS.length} · {step.label}
          </p>
          <h2 id="rf-ob-heading" ref={headingRef} tabIndex={-1} className="rf-ob__title">
            {step.title}
          </h2>
          <p className="rf-ob__blurb">{step.blurb}</p>

          <form key={step.id} className="rf-ob__form" noValidate onSubmit={onSubmit} aria-labelledby="rf-ob-heading" aria-busy={saving}>
            <fieldset className="rf-ob__fieldset" disabled={saving}>
              {step.id === "resume" && (
                <ResumeStep
                  selection={resume}
                  retryFile={resumeRetryFile}
                  onSelect={(selection) => {
                    setResume(selection);
                    setResumeRetryFile(selection?.file ?? null);
                    setSaveError(null);
                  }}
                  profile={data.profile}
                  onApplySuggestions={(patch) => {
                    setProfile(patch);
                    setSaveError(null);
                  }}
                  onContinueWithoutExtraction={() => {
                    resumeExtractionFailedRef.current = false;
                    setSaveError(null);
                    void goTo(index + 1);
                  }}
                  onPendingReviewChange={(next) => {
                    setPendingReview(next);
                    if (!next.hasErrors && !next.hasChecked) {
                      setSaveError((prev) =>
                        prev && (prev.includes("suggestions") || prev.includes("limits")) ? null : prev,
                      );
                    }
                  }}
                  suggestions={resumeSuggestions}
                  extractionError={resumeExtractionError}
                  onSuggestionsChange={setResumeSuggestions}
                  onExtractionErrorChange={setResumeExtractionError}
                  onExtractionFailureChange={(failed) => {
                    resumeExtractionFailedRef.current = failed;
                    if (!failed) {
                      setSaveError((prev) => (prev && prev.includes("extraction") ? null : prev));
                    }
                  }}
                  onCheckingChange={setChecking}
                  error={attempted.resume ? resumeError : undefined}
                />
              )}
              {step.id === "profile" && (
                <>
                  {extendedColumnsMissing && (
                    <p className="rf-auth__notice rf-ob__notice" role="status">
                      Optional Set 5C fields (contact email, phone number, projects, work experience) aren’t enabled in Supabase yet. Leave them blank to save with the Set 5B schema, or apply migration 20261207130000_resume_processing_profile_fields.sql first.
                    </p>
                  )}
                  <ProfileStep
                    profile={data.profile}
                    onChange={setProfile}
                    errors={visible("profile", profileErrors)}
                    touch={touch}
                    yearOptions={yearOptions}
                  />
                </>
              )}
              {step.id === "preferences" && (
                <PreferencesStep
                  prefs={data.preferences}
                  onChange={setPreferences}
                  errors={visible("preferences", preferenceErrors)}
                  touch={touch}
                />
              )}
              {step.id === "review" && (
                <ReviewStep resume={resumeMeta} resumeStored={resume !== null && resume.file === null} data={data} completeness={completeness} onEdit={(i) => move(i)} />
              )}
            </fieldset>

            {saving && (
              <p className="rf-auth__notice rf-ob__notice" role="status">
                {isReview ? "Saving your profile…" : "Saving…"}
              </p>
            )}
            {!saving && saveError && (
              <p className="rf-auth__notice rf-auth__notice--error rf-ob__notice" role="alert">
                {saveError}
              </p>
            )}
            {!saving && !saveError && savedNote && (
              <p className="rf-auth__notice rf-auth__notice--success rf-ob__notice" role="status">
                {savedNote}
              </p>
            )}

            <div className="rf-ob__nav">
              {index > 0 ? (
                <button
                  type="button"
                  className="rf-btn rf-btn--secondary rf-btn--lg rf-ob__back"
                  disabled={saving}
                  onClick={() => void goTo(index - 1)}
                >
                  <span className="rf-btn__label">Back</span>
                </button>
              ) : (
                <span />
              )}
              <p className="rf-ob__nav-hint">{isReview ? "You can edit any section before finishing." : "Your answers are saved when you continue."}</p>
              <SubmitButton
                label={isReview ? (mode === "manage" ? "Save profile" : "Finish setup") : "Continue"}
                busyLabel="Saving…"
                busy={saving}
              />
            </div>
          </form>
        </section>
      )}
    </main>
  );
}
