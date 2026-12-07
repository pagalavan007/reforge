/**
 * Display helpers for the founder discovery UI (Set 7B). Pure JavaScript so they can be unit-tested.
 *
 * Nothing here invents data: a missing value stays missing (null / empty), and the UI decides how to say
 * "not listed". Links are only ever built from http(s) URLs.
 */

/**
 * Returns the URL (trimmed) if it is a plain http(s) URL, otherwise null. Rejects javascript:, data:, mailto:,
 * relative values, and anything with embedded credentials. The database already enforces http(s) on write;
 * this is the second check at the point where a link is rendered.
 */
export function safeHttpUrl(value) {
  if (typeof value !== "string") return null;
  const text = value.trim();
  if (!text) return null;
  try {
    const url = new URL(text);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    if (!url.hostname || url.username || url.password) return null;
    return text;
  } catch {
    return null;
  }
}

/** The safe, de-duplicated http(s) URLs from a list. */
export function uniqueSafeUrls(list) {
  const out = [];
  for (const item of Array.isArray(list) ? list : []) {
    const url = safeHttpUrl(item);
    if (url && !out.includes(url)) out.push(url);
  }
  return out;
}

/** A short, honest label for a link: "razorpay.com/about" (no scheme, no "www.", no trailing slash, max 52 characters). */
export function urlLabel(value) {
  const safe = safeHttpUrl(value);
  if (!safe) return "";
  const url = new URL(safe);
  const host = url.hostname.replace(/^www\./i, "");
  const path = url.pathname.replace(/\/+$/, "");
  const label = `${host}${path}`;
  return label.length > 52 ? `${label.slice(0, 51)}…` : label;
}

/** "Bengaluru, Karnataka", "Karnataka", or null when neither is known. Repeated parts are collapsed. */
export function joinPlace(...parts) {
  const seen = [];
  for (const part of parts) {
    const text = typeof part === "string" ? part.trim() : "";
    if (text && !seen.some((s) => s.toLowerCase() === text.toLowerCase())) seen.push(text);
  }
  return seen.length ? seen.join(", ") : null;
}

/** "7 Dec 2026" in UTC (so server and browser always agree), or null for a missing or invalid date. */
export function formatVerifiedDate(iso) {
  if (typeof iso !== "string" || !iso) return null;
  const time = Date.parse(iso);
  if (Number.isNaN(time)) return null;
  return new Date(time).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
}

/** Label and tone for a verification status. Unknown values are treated as unverified, never as verified. */
export function verificationInfo(status) {
  if (status === "verified") return { label: "Verified", tone: "verified" };
  if (status === "needs_review") return { label: "Needs review", tone: "review" };
  return { label: "Unverified", tone: "unverified" };
}

/** "founded_year" -> "Founded year", "linkedin_url" -> "LinkedIn URL". */
export function fieldLabel(key) {
  const special = { linkedin: "LinkedIn", url: "URL", urls: "URLs" };
  const words = String(key ?? "")
    .split("_")
    .filter(Boolean)
    .map((word, index) => special[word] ?? (index === 0 ? word.charAt(0).toUpperCase() + word.slice(1) : word));
  return words.join(" ");
}

/** How many of the given statuses are "verified". */
export function countVerified(statuses) {
  return (Array.isArray(statuses) ? statuses : []).filter((status) => status === "verified").length;
}
