import dns from "node:dns/promises";
import https from "node:https";
import { isIP } from "node:net";
import { classifyMailDomain, confidenceFor, extractPublicEmails } from "./engine.mjs";

const MAX_RESPONSE_BYTES = 1_000_000;
const REQUEST_TIMEOUT_MS = 4_000;
const MAX_REDIRECTS = 2;
const DEFAULT_PAGE_PATHS = ["/contact", "/contact-us", "/team", "/leadership", "/about", "/company", "/", "/founders"];
const MAX_PAGES_PER_STARTUP = 8;

export function isPublicAddress(address) {
  const version = isIP(address);
  if (version === 4) {
    const octets = address.split(".").map(Number);
    const [a, b, c] = octets;
    if (a === 0 || a === 10 || a === 127 || a >= 224) return false;
    if (a === 100 && b >= 64 && b <= 127) return false;
    if (a === 169 && b === 254) return false;
    if (a === 172 && b >= 16 && b <= 31) return false;
    if (a === 192 && (b === 0 || b === 168)) return false;
    if (a === 192 && b === 88 && c === 99) return false;
    if (a === 198 && (b === 18 || b === 19 || b === 51)) return false;
    if (a === 203 && b === 0 && c === 113) return false;
    return true;
  }
  if (version === 6) {
    const first = Number.parseInt(address.split(":")[0] || "0", 16);
    // Only globally routed unicast (2000::/3); reject mapped/compatible and special ranges.
    return first >= 0x2000 && first <= 0x3fff && !/^2001:db8:/i.test(address);
  }
  return false;
}

async function publicAddresses(hostname) {
  if (hostname === "localhost" || hostname.endsWith(".localhost") || hostname.endsWith(".local")) throw new Error("unsafe_host");
  if (isIP(hostname)) {
    if (!isPublicAddress(hostname)) throw new Error("unsafe_host");
    return [{ address: hostname, family: isIP(hostname) }];
  }
  const addresses = await dns.lookup(hostname, { all: true, verbatim: true });
  if (!addresses.length || addresses.some(({ address }) => !isPublicAddress(address))) throw new Error("unsafe_host");
  return addresses;
}

function requestPinned(url, addresses) {
  return new Promise((resolve, reject) => {
    const target = new URL(url);
    const chosen = addresses[0];
    const req = https.request(target, {
      method: "GET",
      headers: { "User-Agent": "ReachForgeFounderContactResearch/1.0 (+public contact discovery)", Accept: "text/html,text/plain;q=0.9,*/*;q=0.1" },
      lookup: (_hostname, options, callback) => {
        if (options?.all) callback(null, [chosen]);
        else callback(null, chosen.address, chosen.family);
      },
    }, (res) => {
      const chunks = [];
      let bytes = 0;
      res.on("data", (chunk) => {
        bytes += chunk.length;
        if (bytes > MAX_RESPONSE_BYTES) req.destroy(new Error("response_too_large"));
        else chunks.push(chunk);
      });
      res.on("end", () => resolve({ status: res.statusCode ?? 0, headers: res.headers, body: Buffer.concat(chunks).toString("utf8") }));
    });
    req.setTimeout(REQUEST_TIMEOUT_MS, () => req.destroy(new Error("request_timeout")));
    req.on("error", reject);
    req.end();
  });
}

export function isOfficialHostname(hostname, rootDomain) {
  return String(hostname).toLowerCase().replace(/^www\./, "") === String(rootDomain).toLowerCase().replace(/^www\./, "");
}

export async function getOfficialPage(url, rootDomain, { redirects = 0, allowNotFound = false, resolveAddresses = publicAddresses, request = requestPinned } = {}) {
  const target = new URL(url);
  if (target.protocol !== "https:" || target.username || target.password || target.port && target.port !== "443") throw new Error("unsafe_url");
  if (!isOfficialHostname(target.hostname, rootDomain)) throw new Error("off_domain_redirect");
  const addresses = await resolveAddresses(target.hostname);
  const response = await request(target.href, addresses);
  if ([301, 302, 303, 307, 308].includes(response.status)) {
    if (redirects >= MAX_REDIRECTS || !response.headers.location) throw new Error("redirect_limit");
    const next = new URL(response.headers.location, target);
    if (!isOfficialHostname(next.hostname, rootDomain)) throw new Error("off_domain_redirect");
    return getOfficialPage(next.href, rootDomain, { redirects: redirects + 1, allowNotFound, resolveAddresses, request });
  }
  if (allowNotFound && response.status === 404) return "";
  if (response.status < 200 || response.status >= 300) throw new Error(`http_${response.status}`);
  const contentType = String(response.headers["content-type"] ?? "").toLowerCase();
  if (!contentType.includes("text/html") && !contentType.includes("text/plain")) throw new Error("not_html");
  return response.body;
}

export function robotsAllows(robots, path) {
  const lines = robots.split(/\r?\n/);
  let matchingAgent = false;
  const rules = [];
  for (const raw of lines) {
    const line = raw.split("#")[0].trim();
    const separator = line.indexOf(":");
    if (separator < 0) continue;
    const key = line.slice(0, separator).trim().toLowerCase();
    const value = line.slice(separator + 1).trim();
    if (key === "user-agent") {
      matchingAgent = value === "*" || value.toLowerCase().includes("reachforge");
    } else if ((key === "disallow" || key === "allow") && matchingAgent && value) {
      rules.push({ allow: key === "allow", path: value });
    }
  }
  const matching = rules.filter((rule) => path.startsWith(rule.path)).sort((a, b) => b.path.length - a.path.length);
  return matching.length === 0 || matching[0].allow;
}

export function secureWebsiteUrl(raw) {
  if (typeof raw !== "string" || raw.length > 300) return null;
  try {
    const url = new URL(raw);
    if (url.protocol !== "https:" || url.username || url.password || url.port && url.port !== "443") return null;
    return { origin: url.origin, hostname: url.hostname.toLowerCase(), domain: url.hostname.toLowerCase().replace(/^www\./, "") };
  } catch {
    return null;
  }
}

async function resolveMxWithTimeout(domain) {
  let timer;
  try {
    return await Promise.race([
      dns.resolveMx(domain),
      new Promise((_, reject) => { timer = setTimeout(() => reject(new Error("mx_timeout")), 2_000); }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/** Scans only the verified startup's own HTTPS site. It does not visit LinkedIn/social/login sources. */
export async function discoverOfficialEmails({ startups, founderName, paths = DEFAULT_PAGE_PATHS, maxPagesPerStartup = MAX_PAGES_PER_STARTUP, maxScanMs = 22_000, now = Date.now, fetchPage = getOfficialPage, resolveMx = resolveMxWithTimeout }) {
  const warnings = [];
  const results = new Map();
  let pagesChecked = 0;
  let pagesAttempted = 0;
  let sitesChecked = 0;
  let sitesAttempted = 0;
  const requestedPaths = Array.isArray(paths) ? paths : DEFAULT_PAGE_PATHS;
  const pagePaths = [...new Set(requestedPaths.filter((path) => typeof path === "string" && path.startsWith("/") && !path.startsWith("//") && !path.includes("\\") && !path.includes("..")))].slice(0, Math.min(MAX_PAGES_PER_STARTUP, Math.max(1, Number(maxPagesPerStartup) || MAX_PAGES_PER_STARTUP)));
  const verifiedStartups = (Array.isArray(startups) ? startups : []).filter((startup) => startup?.verification_status === "verified" && secureWebsiteUrl(startup.website_url));
  const mxCache = new Map();
  const startedAt = now();
  const withinBudget = () => now() - startedAt < Math.max(1_000, Math.min(22_000, Number(maxScanMs) || 22_000));
  let timeBudgetExhausted = false;
  for (const startup of verifiedStartups) {
    if (!withinBudget()) { timeBudgetExhausted = true; break; }
    const site = secureWebsiteUrl(startup.website_url);
    if (!site) continue;
    sitesAttempted++;
    let robots = "";
    try {
      robots = await fetchPage(`${site.origin}/robots.txt`, site.domain, { allowNotFound: true });
      sitesChecked++;
    } catch {
      warnings.push(`${startup.name}: robots.txt could not be checked; that website was skipped.`);
      continue;
    }
    if (!pagePaths.some((path) => robotsAllows(robots, path))) warnings.push(`${startup.name}: robots.txt disallows the supported public contact paths.`);
    for (const path of pagePaths) {
      if (!withinBudget()) { timeBudgetExhausted = true; break; }
      if (!robotsAllows(robots, path)) continue;
      pagesAttempted++;
      let html;
      try {
        // Compare both www and apex hosts against one normalized official domain.
        html = await fetchPage(`${site.origin}${path}`, site.domain);
      } catch {
        continue;
      }
      pagesChecked++;
      const found = extractPublicEmails(html, site.domain, founderName);
      for (const item of found) {
        const key = item.email;
        if (results.has(key)) continue;
        const emailDomain = key.split("@")[1];
        if (!mxCache.has(emailDomain)) mxCache.set(emailDomain, resolveMx(emailDomain).catch(() => []));
        const mx = await mxCache.get(emailDomain);
        const domainCheck = classifyMailDomain(mx);
        results.set(key, {
          email: item.email,
          startupId: startup.id,
          startupSlug: startup.slug,
          startupName: startup.name,
          status: "DISCOVERED",
          verificationStatus: domainCheck.status,
          sourceName: `${startup.name} official website`,
          sourceUrl: `${site.origin}${path}`,
          method: "official_website_public_page",
          association: item.association,
          confidence: confidenceFor(item.association, domainCheck.status),
          discoveredAt: new Date().toISOString(),
          verificationAt: domainCheck.status === "DOMAIN_VALID" ? new Date().toISOString() : null,
          notes: `${domainCheck.notes} Public listing does not confirm mailbox ownership or deliverability.`,
        });
      }
    }
    if (timeBudgetExhausted) break;
  }
  if (timeBudgetExhausted) warnings.push("The scan reached its total time budget; some eligible pages may not have been checked.");
  return { results: [...results.values()], warnings, pagesChecked, pagesAttempted, sitesChecked, sitesAttempted, timeBudgetExhausted };
}

export const discoveryLimits = Object.freeze({ maxResponseBytes: MAX_RESPONSE_BYTES, requestTimeoutMs: REQUEST_TIMEOUT_MS, maxRedirects: MAX_REDIRECTS, maxPagesPerStartup: MAX_PAGES_PER_STARTUP, maxScanMs: 22_000, defaultPagePaths: DEFAULT_PAGE_PATHS });
