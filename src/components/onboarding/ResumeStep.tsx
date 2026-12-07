"use client";

import { useEffect, useId, useRef, useState, type ChangeEvent, type DragEvent } from "react";
import { RESUME_MAX_LABEL, RESUME_REQUIRED, type ProfileData, type ResumeFile } from "./onboarding-data";
import { extractResume, type ResumeSuggestions } from "./resume-extractor.mjs";
import { ResumeSuggestionsReview, type PendingReviewState } from "./ResumeSuggestionsReview";
import { formatBytes, inspectResume } from "./validation";

/**
 * The resume in the form. `file` is the picked File while it still has to be uploaded; it is null once
 * the resume is stored in the account (or when a saved resume is loaded back in).
 */
export type ResumeSelection = { file: File | null; meta: ResumeFile };

type ResumeStepProps = {
  selection: ResumeSelection | null;
  retryFile: File | null;
  onSelect: (selection: ResumeSelection | null) => void;
  profile: ProfileData;
  onApplySuggestions: (patch: Partial<ProfileData>) => void;
  onContinueWithoutExtraction: () => void;
  onExtractionFailureChange: (failed: boolean) => void;
  onPendingReviewChange?: (state: PendingReviewState) => void;
  suggestions: ResumeSuggestions | null;
  extractionError?: string;
  onSuggestionsChange: (suggestions: ResumeSuggestions | null) => void;
  onExtractionErrorChange: (message: string | undefined) => void;
  /** "Add your resume to continue." once the person has tried to move on without one. */
  error?: string;
  onCheckingChange: (checking: boolean) => void;
};

const ACCEPT = ".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document";

function isSameFile(a: File | null | undefined, b: File | null | undefined): boolean {
  if (!a || !b) return false;
  return a.name === b.name && a.size === b.size && a.lastModified === b.lastModified;
}

export function ResumeStep({
  selection,
  retryFile,
  onSelect,
  profile,
  onApplySuggestions,
  onContinueWithoutExtraction,
  onExtractionFailureChange,
  onPendingReviewChange,
  suggestions,
  extractionError,
  onSuggestionsChange,
  onExtractionErrorChange,
  error,
  onCheckingChange,
}: ResumeStepProps) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const depth = useRef(0);
  const latest = useRef(0);
  const [dragging, setDragging] = useState(false);
  const [checking, setChecking] = useState(false);
  const [pickError, setPickError] = useState<string | undefined>();

  // A file dropped just outside the zone would make the browser open it and throw the form away.
  useEffect(() => {
    const stop = (e: globalThis.DragEvent) => e.preventDefault();
    window.addEventListener("dragover", stop);
    window.addEventListener("drop", stop);
    return () => {
      window.removeEventListener("dragover", stop);
      window.removeEventListener("drop", stop);
    };
  }, []);

  const runExtraction = async (file: File, kind: ResumeFile["kind"], token: number) => {
    try {
      const extracted = await extractResume(file, kind);
      if (token !== latest.current) return;
      onSuggestionsChange(extracted);
      onExtractionErrorChange(undefined);
      onExtractionFailureChange(false);
    } catch (cause) {
      if (token !== latest.current) return;
      onSuggestionsChange(null);
      onExtractionErrorChange(cause instanceof Error ? cause.message : "We couldn’t extract text from this resume.");
      onExtractionFailureChange(true);
    } finally {
      if (token === latest.current) {
        setChecking(false);
        onCheckingChange(false);
      }
    }
  };

  const handleFiles = async (files: File[]) => {
    if (files.length === 0) return;
    if (files.length > 1) {
      setPickError("Add one file at a time.");
      return;
    }
    const file = files[0];
    if (!file) return;

    // Avoid unnecessary repeated extraction when the exact same file is already extracted cleanly.
    if (isSameFile(file, selection?.file) && suggestions && !extractionError) {
      setPickError(undefined);
      return;
    }

    const token = ++latest.current;
    setPickError(undefined);
    setChecking(true);
    onCheckingChange(true);

    const result = await inspectResume(file);
    if (token !== latest.current) return; // a newer pick superseded this one
    // A rejected replacement leaves the previous valid file untouched.
    if (!result.ok) {
      setChecking(false);
      onCheckingChange(false);
      setPickError(result.message);
      return;
    }

    onSelect({ file, meta: result.file });
    onSuggestionsChange(null);
    onExtractionErrorChange(undefined);
    onExtractionFailureChange(false);
    await runExtraction(file, result.file.kind, token);
  };

  const retryExtraction = async () => {
    const targetFile = retryFile ?? selection?.file;
    if (!targetFile || checking) return;
    const token = ++latest.current;
    setPickError(undefined);
    setChecking(true);
    onCheckingChange(true);
    onExtractionErrorChange(undefined);
    onExtractionFailureChange(false);

    if (selection?.meta) {
      await runExtraction(targetFile, selection.meta.kind, token);
      return;
    }

    const result = await inspectResume(targetFile);
    if (token !== latest.current) return;
    if (!result.ok) {
      setChecking(false);
      onCheckingChange(false);
      setPickError(result.message);
      return;
    }
    onSelect({ file: targetFile, meta: result.file });
    await runExtraction(targetFile, result.file.kind, token);
  };

  const onInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    const picked = e.target.files ? Array.from(e.target.files) : [];
    e.target.value = ""; // lets the same file be chosen again after a removal
    void handleFiles(picked);
  };

  const hasFiles = (e: DragEvent) => Array.from(e.dataTransfer?.types ?? []).includes("Files");
  const onDragEnter = (e: DragEvent) => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    depth.current += 1;
    setDragging(true);
  };
  const onDragOver = (e: DragEvent) => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "copy";
  };
  const onDragLeave = () => {
    depth.current = Math.max(0, depth.current - 1);
    if (depth.current === 0) setDragging(false);
  };
  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    depth.current = 0;
    setDragging(false);
    void handleFiles(Array.from(e.dataTransfer.files));
  };

  const remove = () => {
    latest.current += 1; // ignore any check still in flight
    setChecking(false);
    onCheckingChange(false);
    setPickError(undefined);
    onExtractionErrorChange(undefined);
    onSuggestionsChange(null);
    onExtractionFailureChange(false);
    onPendingReviewChange?.({ hasChecked: false, hasErrors: false });
    onSelect(null);
    inputRef.current?.focus();
  };

  const shownError = pickError ?? error;
  const activeRetryFile = retryFile ?? selection?.file ?? null;
  const messageId = `${inputId}-msg`;

  return (
    <div className="rf-ob__resume" data-field="resume">
      <input
        ref={inputRef}
        id={inputId}
        className="rf-ob__file-input"
        type="file"
        accept={ACCEPT}
        onChange={onInputChange}
        aria-describedby={messageId}
        aria-invalid={shownError || extractionError ? true : undefined}
      />

      <div
        className={`rf-ob__zone${dragging ? " is-dragging" : ""}${shownError || extractionError ? " has-error" : ""}`}
        onDragEnter={onDragEnter}
        onDragOver={onDragOver}
        onDragLeave={onDragLeave}
        onDrop={onDrop}
      >
        {selection ? (
          <div className="rf-ob__file">
            <span className={`rf-ob__badge rf-ob__badge--${selection.meta.kind}`} aria-hidden="true">
              {selection.meta.kind.toUpperCase()}
            </span>
            <div className="rf-ob__file-info">
              <p className="rf-ob__file-name" title={selection.meta.name}>
                {selection.meta.name}
              </p>
              <p className="rf-ob__file-meta">
                {formatBytes(selection.meta.size)} · {selection.meta.kind === "pdf" ? "PDF document" : "Word document"}
              </p>
              <p className="rf-ob__status" role="status">
                {checking ? (
                  <>
                    <svg className="rf-auth__spinner" viewBox="0 0 20 20" width="14" height="14" fill="none" aria-hidden="true">
                      <circle cx="10" cy="10" r="7.5" stroke="currentColor" strokeOpacity=".28" strokeWidth="2" />
                      <path d="M17.5 10A7.5 7.5 0 0 0 10 2.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                    </svg>
                    {selection.file && !suggestions && !extractionError ? "Extracting resume text on this device…" : "Checking the new file…"}
                  </>
                ) : extractionError ? (
                  <span>File selected · text extraction failed (you can retry or continue without suggestions)</span>
                ) : (
                  <>
                    <svg viewBox="0 0 16 16" width="14" height="14" fill="none" aria-hidden="true">
                      <path d="m3.5 8.5 3 3 6-7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                    {selection.file ? "Ready · checked, uploads when you continue" : "Saved to your account"}
                  </>
                )}
              </p>
            </div>
            <div className="rf-ob__file-actions">
              <label htmlFor={inputId} className="rf-auth__link rf-ob__action" data-cursor="hover">
                Replace
              </label>
              <button type="button" className="rf-auth__link rf-ob__action" onClick={remove}>
                Remove
              </button>
            </div>
          </div>
        ) : (
          <label htmlFor={inputId} className="rf-ob__drop" data-cursor="hover">
            {checking ? (
              <>
                <svg className="rf-auth__spinner rf-ob__drop-icon" viewBox="0 0 20 20" width="28" height="28" fill="none" aria-hidden="true">
                  <circle cx="10" cy="10" r="7.5" stroke="currentColor" strokeOpacity=".28" strokeWidth="1.6" />
                  <path d="M17.5 10A7.5 7.5 0 0 0 10 2.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
                </svg>
                <span className="rf-ob__drop-title" role="status">
                  Checking your file…
                </span>
              </>
            ) : (
              <>
                <svg className="rf-ob__drop-icon" viewBox="0 0 48 48" width="52" height="52" fill="none" aria-hidden="true">
                  <path d="M14 6h14l8 8v26a2 2 0 0 1-2 2H14a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2Z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
                  <path d="M28 6v8h8" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
                  <path d="M24 36V23m0 0-5 5m5-5 5 5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                <span className="rf-ob__drop-title">{dragging ? "Release to add your resume" : "Drop your resume here"}</span>
                <span className="rf-ob__drop-sub">or</span>
                <span className="rf-btn rf-btn--secondary rf-btn--md rf-ob__browse">
                  <span className="rf-btn__label">Browse files</span>
                </span>
              </>
            )}
          </label>
        )}
      </div>

      <div id={messageId} className="rf-field__msg" aria-live="polite">
        {extractionError ? (
          <p className="rf-field__error" role="alert">
            {extractionError}
          </p>
        ) : shownError ? (
          <p className="rf-field__error">
            <svg viewBox="0 0 16 16" width="14" height="14" fill="none" aria-hidden="true">
              <circle cx="8" cy="8" r="6.6" stroke="currentColor" strokeWidth="1.3" />
              <path d="M8 4.6v4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
              <circle cx="8" cy="11.1" r=".9" fill="currentColor" />
            </svg>
            <span>{shownError}</span>
          </p>
        ) : null}
      </div>

      {extractionError && activeRetryFile && !checking && (
        <div className="rf-ob__extraction-actions">
          <button
            type="button"
            data-retry-extraction="true"
            className="rf-btn rf-btn--secondary rf-btn--md"
            disabled={checking}
            onClick={() => void retryExtraction()}
          >
            <span className="rf-btn__label">Retry extraction</span>
          </button>
          <button type="button" className="rf-auth__link rf-ob__action" onClick={onContinueWithoutExtraction}>
            Continue without suggestions
          </button>
        </div>
      )}

      {suggestions && (
        <ResumeSuggestionsReview
          suggestions={suggestions}
          profile={profile}
          onApply={onApplySuggestions}
          onPendingChange={onPendingReviewChange}
        />
      )}

      <ul className="rf-ob__trust">
        <li>
          <svg viewBox="0 0 16 16" width="15" height="15" fill="none" aria-hidden="true">
            <path d="M4 2.5h5l3 3v8a.5.5 0 0 1-.5.5h-7.5a.5.5 0 0 1-.5-.5v-10.5a.5.5 0 0 1 .5-.5Z" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" />
          </svg>
          PDF or DOCX, up to {RESUME_MAX_LABEL}
        </li>
        <li>
          <svg viewBox="0 0 16 16" width="15" height="15" fill="none" aria-hidden="true">
            <rect x="3" y="7" width="10" height="6.5" rx="1.3" stroke="currentColor" strokeWidth="1.3" />
            <path d="M5.5 7V5.2a2.5 2.5 0 0 1 5 0V7" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
          </svg>
          Stored privately in your account
        </li>
        <li>
          <svg viewBox="0 0 16 16" width="15" height="15" fill="none" aria-hidden="true">
            <rect x="2.5" y="3" width="11" height="7.5" rx="1.2" stroke="currentColor" strokeWidth="1.3" />
            <path d="M6 13.5h4M8 10.5v3" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
          </svg>
          Text is read on this device and not sent to an AI service
        </li>
      </ul>
      {!RESUME_REQUIRED && <p className="rf-ob__fine">You can skip this for now.</p>}
    </div>
  );
}
