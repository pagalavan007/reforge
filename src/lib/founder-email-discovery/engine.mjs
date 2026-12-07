const EMAIL_RE = /\b[A-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Z0-9](?:[A-Z0-9-]{0,61}[A-Z0-9])?(?:\.[A-Z0-9](?:[A-Z0-9-]{0,61}[A-Z0-9])?)+\b/gi;
const GENERIC_LOCAL_PARTS = new Set(["support", "help", "sales", "privacy", "security", "press", "media", "careers", "jobs", "billing", "abuse", "noreply", "no-reply", "postmaster"]);

export function normalizeEmail(value) {
  return typeof value === "string" ? value.trim().toLowerCase() : "";
}

export function isValidEmailSyntax(value) {
  const email = normalizeEmail(value);
  return email.length <= 254 && /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(email) && !email.includes("..");
}

export function emailBelongsToDomain(value, domain) {
  if (!isValidEmailSyntax(value) || typeof domain !== "string") return false;
  const emailDomain = normalizeEmail(value).split("@")[1];
  const base = domain.trim().toLowerCase().replace(/^www\./, "");
  return Boolean(base) && (emailDomain === base || emailDomain.endsWith(`.${base}`));
}

function decodeHtml(value) {
  return value
    .replace(/&commat;|&#0*64;|&#x0*40;/gi, "@")
    .replace(/&period;|&#0*46;|&#x0*2e;/gi, ".")
    .replace(/&colon;|&#0*58;|&#x0*3a;/gi, ":")
    .replace(/&amp;/gi, "&")
    .replace(/&#x([\da-f]{1,6});/gi, (_, code) => String.fromCodePoint(Number.parseInt(code, 16)))
    .replace(/&#(\d{1,7});/g, (_, code) => String.fromCodePoint(Number(code)));
}

function visibleText(html) {
  return decodeHtml(html)
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<(script|style|noscript|svg)[^>]*>[\s\S]*?<\/\1\s*>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ");
}

function isFounderAssociated(email, context, nameParts) {
  const address = email.toLowerCase();
  if (GENERIC_LOCAL_PARTS.has(email.split("@")[0].toLowerCase())) return null;
  const around = context.toLowerCase().replace(address, "");
  if (nameParts.some((part) => part.length >= 3 && new RegExp(`(?:^|[^a-z0-9])${part}(?:$|[^a-z0-9])`).test(around))) return "founder_mentioned_near_address";
  const localTokens = email.split("@")[0].toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
  if (nameParts.some((part) => part.length >= 3 && localTokens.includes(part))) return "founder_name_in_address";
  return null;
}

/** Extract only public addresses on the startup's own domain, with an explicit association note. */
export function extractPublicEmails(html, domain, founderName = "") {
  if (typeof html !== "string" || html.length > 1_000_000 || typeof domain !== "string") return [];
  const text = visibleText(html);
  const nameParts = founderName.toLowerCase().split(/[^a-z]+/).filter((part) => part.length >= 3);
  const candidates = new Map();
  for (const match of text.matchAll(EMAIL_RE)) {
    const email = normalizeEmail(match[0]);
    if (!emailBelongsToDomain(email, domain) || candidates.has(email)) continue;
    const index = match.index ?? 0;
    const association = isFounderAssociated(email, text.slice(Math.max(0, index - 180), index + 180), nameParts);
    if (association) candidates.set(email, { email, association });
  }
  return [...candidates.values()];
}

/** MX availability is a domain-level signal, never proof that an individual mailbox exists. */
export function classifyMailDomain(mxRecords) {
  return Array.isArray(mxRecords) && mxRecords.length > 0
    ? { status: "DOMAIN_VALID", notes: "The email domain publishes MX records; this does not prove the mailbox exists." }
    : { status: "UNVERIFIED", notes: "No usable MX evidence was available; mailbox existence was not checked." };
}

export function confidenceFor(association, domainStatus) {
  if (association === "founder_mentioned_near_address" && domainStatus === "DOMAIN_VALID") return "higher_public_evidence";
  if (association === "founder_name_in_address" && domainStatus === "DOMAIN_VALID") return "limited_public_evidence";
  return "low";
}

export function sanitizeDiscoveryResult(result) {
  if (!result || typeof result !== "object") return null;
  const email = normalizeEmail(result.email);
  const status = ["DISCOVERED", "INFERRED", "DOMAIN_VALID", "VERIFIED", "UNVERIFIED"].includes(result.status) ? result.status : "UNVERIFIED";
  if (!isValidEmailSyntax(email)) return null;
  if (result.association !== "founder_name_in_address" && result.association !== "founder_mentioned_near_address") return null;
  const sourceUrl = typeof result.sourceUrl === "string" && /^https:\/\//i.test(result.sourceUrl) ? result.sourceUrl : null;
  const sourceName = typeof result.sourceName === "string" ? result.sourceName.slice(0, 120) : "Official startup website";
  const method = typeof result.method === "string" ? result.method.slice(0, 120) : "public_website_scan";
  const association = result.association;
  return {
    email,
    startupId: typeof result.startupId === "string" ? result.startupId.slice(0, 80) : null,
    startupSlug: typeof result.startupSlug === "string" ? result.startupSlug.slice(0, 80) : null,
    startupName: typeof result.startupName === "string" ? result.startupName.slice(0, 120) : null,
    status,
    verificationStatus: result.verificationStatus === "DOMAIN_VALID" ? "DOMAIN_VALID" : "UNVERIFIED",
    sourceName,
    sourceUrl,
    method,
    association,
    confidence: typeof result.confidence === "string" ? result.confidence.slice(0, 60) : "low",
    discoveredAt: typeof result.discoveredAt === "string" && !Number.isNaN(Date.parse(result.discoveredAt)) ? result.discoveredAt : new Date().toISOString(),
    verificationAt: result.verificationStatus === "DOMAIN_VALID" && typeof result.verificationAt === "string" && !Number.isNaN(Date.parse(result.verificationAt)) ? result.verificationAt : null,
    notes: typeof result.notes === "string" ? result.notes.slice(0, 500) : "Public source found; mailbox existence and deliverability have not been verified.",
  };
}
