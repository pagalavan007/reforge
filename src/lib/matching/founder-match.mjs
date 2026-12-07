/**
 * Founder matching (Set 7C). Pure, deterministic, and local: no network, no model, no resume file.
 *
 * A match is only a statement that the same words appear on the signed-in person's saved profile and on
 * a directory record. It never claims two people shared a job, a college, or a project unless that
 * string is present on both sides. Missing text is left unscored. It is not treated as a zero, and it
 * is not filled in.
 *
 * Score
 *   Each factor that has text on both sides receives:
 *     0   if nothing overlaps
 *     55  for one overlapping item
 *     80  for two
 *     100 for three or more
 *   Location is the exception: any preferred place that matches a recorded city or state scores 100,
 *   otherwise 0. One hit is enough; a second city is not a stronger match.
 *   Overall = round(sum(factorScore × weight) / sum(weights of scored factors)).
 *   Factors with nothing to compare are omitted from that division. They are listed as gaps.
 *
 * Default weights (they add up to 100; pass `weights` to override):
 *   skill 30, industry 25, education 20, project 15, location 10.
 *
 * What is compared
 *   skill      profile skills                          against role, startup name, industry,
 *                                                       sub-industry, description, biography
 *   industry   interests and preferred domains         against industry, sub-industry, description
 *   education  college, degree, branch, experience,    against the biography only
 *              and work-experience lines
 *   project    project lines and career goals          against startup name, description, biography
 *   location   preferred places, when the profile      against startup and founder city and state
 *              actually has them
 *
 * Preferred startup stage is reported when both sides have it, and it is not part of the score.
 * Preferred places are stored on the profile and passed into matching; the factor is omitted when none are saved.
 *
 * Tiers
 *   strong        score ≥ 60, overlaps in at least two factors, and at least 45 weight was scored
 *   partial       at least one scored factor (including a real zero when nothing overlapped)
 *   insufficient  the profile or the directory record does not have enough text to compare
 */

export const DEFAULT_MATCH_WEIGHTS = Object.freeze({
  skill: 30,
  industry: 25,
  education: 20,
  project: 15,
  location: 10,
});

export const FACTOR_ORDER = ["skill", "industry", "education", "project", "location"];

export const STRONG_MIN_SCORE = 60;
export const STRONG_MIN_FACTORS = 2;
export const STRONG_MIN_WEIGHT = 45;

/** Abbreviations and spellings that mean the same thing. The directory text must still contain the alias. */
export const TERM_ALIASES = Object.freeze({
  js: ["javascript"],
  javascript: ["js"],
  "node js": ["nodejs"],
  nodejs: ["node js"],
  ml: ["machine learning"],
  "machine learning": ["ml"],
  "ai ml": ["artificial intelligence", "machine learning"],
  "artificial intelligence": ["machine learning"],
  "ui ux": ["user experience", "user interface"],
  "ui ux design": ["user experience", "user interface"],
  "e commerce": ["ecommerce"],
  ecommerce: ["e commerce"],
  bangalore: ["bengaluru"],
  bengaluru: ["bangalore"],
  bombay: ["mumbai"],
  mumbai: ["bombay"],
  calcutta: ["kolkata"],
  kolkata: ["calcutta"],
  madras: ["chennai"],
  chennai: ["madras"],
});

const STOPWORDS = new Set([
  "and", "the", "for", "with", "from", "that", "this", "your", "into", "over", "you", "our",
  "a", "an", "of", "in", "on", "to", "at", "or", "as", "by", "be", "is", "was", "who", "his",
  "her", "their", "after", "before", "about", "also", "per", "not", "are", "were", "been",
]);

/** Tokens that are too generic to count as a company, school, or project on their own. */
const GENERIC_TOKENS = new Set([
  "intern", "internship", "engineer", "engineering", "developer", "software", "company",
  "worked", "working", "startup", "founder", "cofounder", "university", "college", "student",
  "project", "projects", "team", "india", "indian", "before", "after", "during", "using",
  "built", "building", "development", "senior", "junior", "summer", "role", "interned",
  "experience", "professional", "technology", "technologies", "platform", "business", "online",
  "computer", "science", "chief", "officer", "head", "manager", "analyst", "associate",
]);

const FACTOR_LABELS = {
  skill: "Skills and technology",
  industry: "Industry and domain",
  education: "Education and experience",
  project: "Projects and interests",
  location: "Location preference",
};

function asText(value, max) {
  if (typeof value !== "string") return "";
  return value.replace(/\s+/g, " ").trim().slice(0, max);
}

function asList(value, maxItems, maxLen) {
  if (!Array.isArray(value)) return [];
  const out = [];
  const seen = new Set();
  for (const entry of value) {
    const text = asText(entry, maxLen);
    const key = normalize(text);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(text);
    if (out.length >= maxItems) break;
  }
  return out;
}

/** Lower-case, punctuation folded to spaces. "&" becomes the word "and". */
export function normalize(value) {
  return String(value ?? "")
    .toLowerCase()
    .normalize("NFKC")
    .replace(/&/g, " and ")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function containsPhrase(hayNorm, phraseNorm) {
  if (!phraseNorm) return false;
  return ` ${hayNorm} `.includes(` ${phraseNorm} `);
}

/**
 * Returns the directory wording that satisfied the phrase, or null.
 * A single short leftover token (the "tech" inside "B.Tech") does not count.
 * Aliases are accepted once, and only when that alias is itself present.
 */
export function matchPhrase(raw, haystack, { allowAlias = true } = {}) {
  const hayNorm = normalize(haystack);
  const phrase = normalize(raw);
  if (!hayNorm || phrase.length < 2) return null;
  if (containsPhrase(hayNorm, phrase)) return phrase;

  const original = String(raw ?? "");
  if (/[^\p{L}\p{N}]/u.test(original)) {
    const compactPhrase = phrase.replace(/ /g, "");
    const compactHay = hayNorm.replace(/ /g, "");
    if (compactPhrase.length >= 4 && compactHay.includes(compactPhrase)) return phrase;
  }

  const parts = phrase.split(" ").filter(Boolean);
  const significant = parts.filter((word) => word.length >= 3 && !STOPWORDS.has(word));
  if (significant.length >= 2 && significant.every((word) => containsPhrase(hayNorm, word))) return phrase;
  if (parts.length === 1 && significant.length === 1 && containsPhrase(hayNorm, significant[0])) return significant[0];

  if (allowAlias && Object.hasOwn(TERM_ALIASES, phrase)) {
    for (const alias of TERM_ALIASES[phrase]) {
      const hit = matchPhrase(alias, haystack, { allowAlias: false });
      if (hit) return hit;
    }
  }
  return null;
}

function clauses(raw) {
  return String(raw ?? "")
    .split(/\n|;|•|\||,|(?:\s+at\s+)|(?:\s+with\s+)|(?:\s+for\s+)/i)
    .map((part) => part.trim())
    .filter((part) => part.length >= 3);
}

function distinctiveTokens(raw) {
  return normalize(raw)
    .split(" ")
    .filter((word) => word.length >= 5 && !STOPWORDS.has(word) && !GENERIC_TOKENS.has(word));
}

function coverageScore(matchCount) {
  if (matchCount <= 0) return 0;
  if (matchCount === 1) return 55;
  if (matchCount === 2) return 80;
  return 100;
}

export function sanitizeBackground(input) {
  const source = input && typeof input === "object" ? input : {};
  return {
    skills: asList(source.skills, 20, 40),
    interests: asList(source.interests, 10, 40),
    domains: asList(source.domains, 14, 40),
    projects: asList(source.projects, 10, 240),
    workExperience: asList(source.workExperience, 10, 240),
    experience: asText(source.experience, 600),
    college: asText(source.college, 120),
    degree: asText(source.degree, 60),
    branch: asText(source.branch, 80),
    goals: asText(source.goals, 500),
    stages: asList(source.stages, 5, 40),
    preferredLocations: asList(source.preferredLocations, 8, 80),
  };
}

/** Copies only matching fields off a saved onboarding profile. Email, phone, and URLs are dropped. */
export function backgroundFromSaved(saved) {
  const profile = saved?.data?.profile ?? {};
  const preferences = saved?.data?.preferences ?? {};
  return sanitizeBackground({
    skills: profile.skills,
    interests: profile.interests,
    projects: profile.projects,
    workExperience: profile.workExperience,
    experience: profile.experience,
    college: profile.college,
    degree: profile.degree,
    branch: profile.branch,
    domains: preferences.domains,
    goals: preferences.goals,
    stages: preferences.stages,
    preferredLocations: preferences.locations ?? saved?.preferredLocations,
  });
}

/**
 * Bounded directory keywords for finding candidate records across the full database.
 * More specific profile terms come first; the matching score still decides relevance locally.
 */
export function profileDirectorySearchTerms(background, limit = 16) {
  const person = sanitizeBackground(background);
  const fields = [
    ...person.skills,
    ...person.domains,
    ...person.interests,
    ...person.projects,
    ...person.workExperience,
    person.college,
    person.degree,
    person.branch,
    person.experience,
    person.goals,
    ...person.preferredLocations,
  ];
  const terms = new Set();
  for (const value of fields) {
    for (const word of normalize(value).split(" ")) {
      if (word.length < 2 || STOPWORDS.has(word) || GENERIC_TOKENS.has(word)) continue;
      terms.add(word);
      if (terms.size >= Math.min(32, Math.max(1, Number.isInteger(limit) ? limit : 16))) return [...terms];
    }
  }
  return [...terms];
}

export function profileReadiness(background) {
  const person = sanitizeBackground(background);
  const present = [];
  if (person.skills.length) present.push("skills");
  if (person.interests.length || person.domains.length) present.push("interests or preferred domains");
  if (person.college || person.degree || person.branch) present.push("education");
  if (person.projects.length || person.workExperience.length || person.experience || person.goals) {
    present.push("projects or experience");
  }
  const missing = [];
  if (!person.skills.length) missing.push("skills");
  if (!person.interests.length && !person.domains.length) missing.push("interests or preferred domains");
  if (!person.college && !person.degree && !person.branch) missing.push("education");
  if (!person.projects.length && !person.workExperience.length && !person.experience) missing.push("projects or work experience");
  if (!person.preferredLocations.length) missing.push("a preferred location");
  return { ready: present.length > 0, present, missing, background: person };
}

function field(id, label, value) {
  const text = asText(value, 2000);
  return text ? { id, label, text } : null;
}

function candidateFields(card) {
  // Match only fields whose owning directory record is verified. A verified company does
  // not make an unverified founder biography (or founder-company link) verified too.
  const startupVerified = card.startup_verification_status === "verified";
  const founderVerified = card.founder_verification_status === "verified";
  const linkVerified = card.link_verification_status === "verified";
  return {
    role: linkVerified ? field("role", "the verified listed role", card.role) : null,
    name: startupVerified ? field("name", "the verified startup name", card.startup_name) : null,
    industry: startupVerified ? field("industry", "the verified industry", card.industry) : null,
    sub: startupVerified ? field("sub", "the verified sub-industry", card.sub_industry) : null,
    description: startupVerified ? field("description", "the verified startup description", card.startup_description) : null,
    bio: founderVerified ? field("bio", "this verified founder biography", card.founder_bio ?? card.bio) : null,
    startupCity: startupVerified ? field("startupCity", "the verified startup city", card.startup_city) : null,
    startupState: startupVerified ? field("startupState", "the verified startup state", card.startup_state) : null,
    founderCity: founderVerified ? field("founderCity", "the verified founder city", card.founder_city) : null,
    founderState: founderVerified ? field("founderState", "the verified founder state", card.founder_state) : null,
  };
}

function searchItems(items, fields) {
  const overlaps = [];
  const seen = new Set();
  for (const item of items) {
    for (const source of fields) {
      if (!source) continue;
      const found = matchPhrase(item, source.text);
      if (!found) continue;
      const key = `${normalize(item)}|${source.id}`;
      if (seen.has(key)) break;
      seen.add(key);
      overlaps.push({
        text: item,
        matchedText: found,
        sourceId: source.id,
        sourceLabel: source.label,
      });
      break;
    }
  }
  return overlaps;
}

/** A long line counts when the whole line matches, or when one distinctive word inside it does. */
function searchProse(items, fields) {
  const probes = [];
  for (const item of items) {
    probes.push(item);
    for (const clause of clauses(item)) {
      if (normalize(clause) !== normalize(item)) probes.push(clause);
    }
    for (const token of distinctiveTokens(item)) probes.push(token);
  }
  const overlaps = searchItems(probes, fields);
  // Prefer the shortest honest fragment so a whole sentence is not presented as shared history.
  const bySource = new Map();
  for (const overlap of overlaps) {
    const key = `${overlap.sourceId}|${normalize(overlap.matchedText)}`;
    const previous = bySource.get(key);
    if (!previous || overlap.text.length < previous.text.length) bySource.set(key, overlap);
  }
  const list = [...bySource.values()];
  return list.filter((overlap) => {
    const text = normalize(overlap.text);
    return !list.some((other) => {
      if (other === overlap || other.sourceId !== overlap.sourceId) return false;
      const longer = normalize(other.text);
      return longer !== text && longer.includes(text);
    });
  });
}

function factorResult(id, weight, items, fields, emptyUser, emptyRecord) {
  const usable = fields.filter(Boolean);
  if (!items.length) {
    return { id, label: FACTOR_LABELS[id], weight, status: "unavailable", reason: "not_on_profile", score: null, overlaps: [], note: emptyUser };
  }
  if (!usable.length) {
    return { id, label: FACTOR_LABELS[id], weight, status: "unavailable", reason: "not_on_record", score: null, overlaps: [], note: emptyRecord };
  }
  const overlaps = id === "education" || id === "project" ? searchProse(items, usable) : searchItems(items, usable);
  const distinct = new Set(overlaps.map((overlap) => normalize(overlap.text))).size;
  return {
    id,
    label: FACTOR_LABELS[id],
    weight,
    status: distinct > 0 ? "overlap" : "none",
    reason: null,
    score: coverageScore(distinct),
    overlaps,
    note: distinct > 0 ? null : `No overlap between your ${FACTOR_LABELS[id].toLowerCase()} and the text on record.`,
  };
}

function resolveWeights(override) {
  const source = override && typeof override === "object" ? override : {};
  const weights = {};
  for (const id of FACTOR_ORDER) {
    const value = source[id];
    const number = typeof value === "number" && Number.isFinite(value) ? value : DEFAULT_MATCH_WEIGHTS[id];
    weights[id] = Math.max(0, number);
  }
  const total = FACTOR_ORDER.reduce((sum, id) => sum + weights[id], 0);
  if (total <= 0) return { ...DEFAULT_MATCH_WEIGHTS };
  return weights;
}

function stageNotes(person, card) {
  const notes = [];
  if (card.startup_verification_status !== "verified") {
    if (person.stages.length && !person.stages.some((item) => item.toLowerCase() === "open to any stage")) {
      notes.push("Startup stage is not verified, so it was not compared with your preferred stages. Stage is not part of the match score.");
    }
    return notes;
  }
  const stage = asText(card.stage, 40);
  const open = person.stages.some((item) => item.toLowerCase() === "open to any stage");
  if (!person.stages.length || open) return notes;
  if (!stage) {
    notes.push("This startup’s stage is not on record, so it was not compared with your preferred stages. Stage is not part of the match score.");
    return notes;
  }
  const wanted = person.stages.some((item) => item.toLowerCase() === stage.toLowerCase());
  notes.push(
    wanted
      ? `Your preferred stages include ${stage}, which is the stage on record. Stage is not part of the match score.`
      : `Your preferred stages do not include the stage on record (${stage}). Stage is not part of the match score.`,
  );
  return notes;
}

function cardComparable(fields) {
  return Boolean(fields.industry || fields.sub || fields.description || fields.bio || fields.role || fields.name);
}

export function scoreFounder(background, card, options = {}) {
  const person = sanitizeBackground(background);
  const record = card && typeof card === "object" ? card : {};
  const weights = resolveWeights(options.weights);
  const fields = candidateFields(record);
  const comparable = cardComparable(fields);

  const factors = [
    factorResult(
      "skill",
      weights.skill,
      person.skills,
      [fields.role, fields.name, fields.industry, fields.sub, fields.description, fields.bio],
      "Skills are not on your profile, so skill overlap was not scored.",
      "This record has no role, industry, description, or biography to compare with your skills.",
    ),
    factorResult(
      "industry",
      weights.industry,
      [...person.interests, ...person.domains],
      [fields.industry, fields.sub, fields.description],
      "Interests and preferred domains are not on your profile, so industry overlap was not scored.",
      "This startup has no industry or description on record, so domain overlap was not scored.",
    ),
    factorResult(
      "education",
      weights.education,
      [person.college, person.degree, person.branch, person.experience, ...person.workExperience].filter(Boolean),
      [fields.bio],
      "Education and work history are not on your profile, so that comparison was not scored.",
      "This founder has no biography on record, so education and past companies could not be compared.",
    ),
    factorResult(
      "project",
      weights.project,
      [...person.projects, person.goals].filter(Boolean),
      [fields.name, fields.description, fields.bio],
      "Projects and career goals are not on your profile, so that comparison was not scored.",
      "This record has no startup name, description, or biography to compare with your projects.",
    ),
    factorResult(
      "location",
      weights.location,
      person.preferredLocations,
      [fields.startupCity, fields.startupState, fields.founderCity, fields.founderState],
      "You have no saved location preference, so location was not scored.",
      "No city or state is on record for this startup or founder, so your location preference was not scored.",
    ),
  ];

  if (options.biographyUnread) {
    const education = factors.find((factor) => factor.id === "education");
    if (education && education.reason === "not_on_record") {
      education.note = "Founder biographies could not be loaded, so education and past companies were not compared.";
    }
  }

  const scored = factors.filter((factor) => factor.score != null && factor.weight > 0);
  const denom = scored.reduce((sum, factor) => sum + factor.weight, 0);
  const overlapFactors = factors.filter((factor) => factor.status === "overlap");
  const ready = profileReadiness(person).ready;
  let score = null;
  let tier = "insufficient";

  if (ready && comparable && denom > 0) {
    score = Math.round(scored.reduce((sum, factor) => sum + factor.score * factor.weight, 0) / denom);
    const scoredWeight = scored.reduce((sum, factor) => sum + factor.weight, 0);
    if (score >= STRONG_MIN_SCORE && overlapFactors.length >= STRONG_MIN_FACTORS && scoredWeight >= STRONG_MIN_WEIGHT) {
      tier = "strong";
    } else {
      tier = "partial";
    }
  }

  const gaps = factors.filter((factor) => factor.status === "unavailable").map((factor) => factor.note);
  if (record.startup_verification_status !== "verified") gaps.push("Startup details are not verified, so they were not used for matching.");
  if (record.founder_verification_status !== "verified") gaps.push("Founder details are not verified, so they were not used for matching.");
  if (record.link_verification_status !== "verified") gaps.push("The founder-startup connection is not verified, so the listed role was not used for matching.");
  if (options.projectsUnavailable) {
    gaps.push("Projects and work experience could not be read because those profile columns are not in the database yet. They were not used.");
  }
  const contextNotes = stageNotes(person, record);
  const strongest = [...overlapFactors]
    .sort((a, b) => b.score * b.weight - a.score * a.weight || FACTOR_ORDER.indexOf(a.id) - FACTOR_ORDER.indexOf(b.id))
    .slice(0, 3)
    .map((factor) => factor.label);

  const scoredWeight = scored.reduce((sum, factor) => sum + factor.weight, 0);
  const totalWeight = FACTOR_ORDER.reduce((sum, id) => sum + weights[id], 0);
  let confidence = "low";
  if (tier === "strong" && scoredWeight >= 75 && gaps.length <= 1) confidence = "high";
  else if (tier !== "insufficient" && scoredWeight >= 45 && overlapFactors.length >= 1) confidence = "medium";

  return {
    founderId: typeof record.founder_id === "string" ? record.founder_id : "",
    startupId: typeof record.startup_id === "string" ? record.startup_id : "",
    founderSlug: typeof record.founder_slug === "string" ? record.founder_slug : "",
    fullName: asText(record.full_name, 120),
    startupName: asText(record.startup_name, 120),
    score,
    tier,
    confidence,
    overlapCount: overlapFactors.length,
    scoredWeight,
    totalWeight,
    factors,
    strongest,
    gaps,
    contextNotes,
    limitedOverlap: tier === "partial" && overlapFactors.length === 0,
  };
}

export function compareMatches(a, b) {
  const scoreA = a.score == null ? -1 : a.score;
  const scoreB = b.score == null ? -1 : b.score;
  if (scoreA !== scoreB) return scoreB - scoreA;
  const byName = a.fullName.localeCompare(b.fullName, "en");
  if (byName) return byName;
  const byStartup = a.startupName.localeCompare(b.startupName, "en");
  if (byStartup) return byStartup;
  const byFounder = a.founderId.localeCompare(b.founderId);
  if (byFounder) return byFounder;
  return a.startupId.localeCompare(b.startupId);
}

export function rankFounderCards(background, cards, options = {}) {
  const list = Array.isArray(cards) ? cards : [];
  return list
    .filter((card) => card && typeof card === "object" && typeof card.founder_id === "string" && typeof card.startup_id === "string")
    .map((card) => scoreFounder(background, card, options))
    .sort(compareMatches);
}

/** Best card per founder among matches that actually overlap. Insufficient and zero-overlap rows are left out. */
export function recommendFounders(ranked, limit = 3) {
  const seen = new Set();
  const out = [];
  const cap = Number.isInteger(limit) && limit > 0 ? limit : 3;
  for (const match of Array.isArray(ranked) ? ranked : []) {
    if (!match || match.tier === "insufficient" || match.limitedOverlap || !(match.score > 0)) continue;
    if (!match.founderId || seen.has(match.founderId)) continue;
    seen.add(match.founderId);
    out.push(match);
    if (out.length >= cap) break;
  }
  return out;
}

/** Distinct, score-ordered founders to explore when no evidence-based recommendation is available. */
export function exploreFounderAlternatives(ranked, limit = 3) {
  const seen = new Set();
  const out = [];
  const cap = Number.isInteger(limit) && limit > 0 ? limit : 3;
  for (const match of Array.isArray(ranked) ? ranked : []) {
    if (!match || !match.founderId || seen.has(match.founderId)) continue;
    seen.add(match.founderId);
    out.push(match);
    if (out.length >= cap) break;
  }
  return out;
}

export function tierLabel(match) {
  if (!match || match.tier === "insufficient") return "Insufficient information";
  if (match.tier === "strong") return "Strong match";
  if (match.limitedOverlap) return "Limited overlap";
  return "Partial match";
}

export function matchKey(match) {
  return `${match.founderId}:${match.startupId}`;
}
