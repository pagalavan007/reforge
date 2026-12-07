import { Glyph } from "@/components/landing/ForgeButton";

type SubmitButtonProps = {
  label: string;
  busyLabel: string;
  busy: boolean;
  /** Blocks submits without the spinner (e.g. a resend cooldown). */
  locked?: boolean;
};

/**
 * Same pill-and-disc button as the landing page, as a real <button type="submit">.
 * While busy it stays focusable (aria-disabled, not disabled) so focus is never lost,
 * ignores repeat submits (the form guards this too), and swaps the arrow for a spinner.
 */
export function SubmitButton({ label, busyLabel, busy, locked = false }: SubmitButtonProps) {
  const inactive = busy || locked;
  return (
    <button
      type="submit"
      className="rf-btn rf-btn--primary rf-btn--lg has-disc rf-auth__submit"
      aria-disabled={inactive}
      aria-busy={busy}
      onClick={(e) => inactive && e.preventDefault()}
    >
      <span className="rf-btn__label">{busy ? busyLabel : label}</span>
      <span className="rf-btn__disc rf-btn__disc--arrow" aria-hidden="true">
        {busy ? (
          <svg className="rf-auth__spinner" viewBox="0 0 20 20" width="18" height="18" fill="none">
            <circle cx="10" cy="10" r="7.5" stroke="currentColor" strokeOpacity=".28" strokeWidth="2" />
            <path d="M17.5 10A7.5 7.5 0 0 0 10 2.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
        ) : (
          <>
            <span className="rf-btn__glyph rf-btn__glyph--out">
              <Glyph kind="arrow" />
            </span>
            <span className="rf-btn__glyph rf-btn__glyph--in">
              <Glyph kind="arrow" />
            </span>
          </>
        )}
      </span>
    </button>
  );
}
