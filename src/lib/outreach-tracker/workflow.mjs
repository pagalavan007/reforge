export const OUTREACH_STATUSES = Object.freeze(["draft", "approved", "sent", "replied", "follow_up", "closed"]);

export const OUTREACH_TRANSITIONS = Object.freeze({
  draft: Object.freeze(["draft", "approved", "closed"]),
  approved: Object.freeze(["draft", "approved", "sent", "closed"]),
  sent: Object.freeze(["sent", "replied", "follow_up", "closed"]),
  replied: Object.freeze(["replied", "follow_up", "closed"]),
  follow_up: Object.freeze(["sent", "replied", "follow_up", "closed"]),
  closed: Object.freeze(["draft", "approved", "closed"]),
});

export function canTransitionOutreach(previous, next) {
  return OUTREACH_TRANSITIONS[previous]?.includes(next) ?? false;
}

/** Convert a date-input value to a timestamp. Blank means explicitly cancel the scheduled date. */
export function normalizeFollowUpDate(value) {
  if (value == null || value === "") return { valid: true, value: null };
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return { valid: false, value: null };
  const date = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) return { valid: false, value: null };
  return { valid: true, value: date.toISOString() };
}
