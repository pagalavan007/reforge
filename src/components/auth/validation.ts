/**
 * Pure client-side validators. Each returns an error message, or undefined when valid.
 * Messages are written to be read aloud by a screen reader, so they stand alone.
 */

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 128;
export const PASSWORD_HINT = "At least 8 characters, with a letter and a number.";

export function validateEmail(raw: string): string | undefined {
  const value = raw.trim();
  if (!value) return "Enter your email address.";
  if (value.length > 254 || !EMAIL_PATTERN.test(value)) {
    return "Enter a valid email address, like name@example.com.";
  }
}

export function validateFullName(raw: string): string | undefined {
  const value = raw.trim();
  if (!value) return "Enter your full name.";
  if (value.length < 2) return "Your name looks too short. Enter your full name.";
  if (value.length > 80) return "Keep your name to 80 characters or fewer.";
  if (!/\p{L}/u.test(value)) return "Enter your name using letters.";
}

/** Login only checks presence: strength rules belong to account creation. */
export function validateLoginPassword(value: string): string | undefined {
  if (!value) return "Enter your password.";
}

export function validateNewPassword(value: string): string | undefined {
  if (!value) return "Create a password.";
  if (value.length < PASSWORD_MIN_LENGTH) return `Use at least ${PASSWORD_MIN_LENGTH} characters.`;
  if (value.length > PASSWORD_MAX_LENGTH) return `Keep your password to ${PASSWORD_MAX_LENGTH} characters or fewer.`;
  if (!/\p{L}/u.test(value) || !/\d/.test(value)) return "Include at least one letter and one number.";
}

export function validateConfirmPassword(confirm: string, password: string): string | undefined {
  if (!confirm) return "Confirm your password.";
  if (confirm !== password) return "Passwords don’t match.";
}
