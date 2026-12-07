/**
 * Proof that this browser just opened a password-recovery link. /auth/confirm sets the cookie
 * (httpOnly, holding the user id) after Supabase accepts the link; /auth/recovery requires it,
 * and a live session for that same user, before saving a new password.
 */
export const RECOVERY_COOKIE = "rf-recovery";

/** How long someone has to finish choosing a new password after opening the link. */
export const RECOVERY_WINDOW_SECONDS = 15 * 60;
