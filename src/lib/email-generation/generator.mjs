/** Deterministic, provider-independent email generation. This module makes no network requests. */

export const EMAIL_PURPOSES = Object.freeze(["internship", "job", "collaboration", "introduction"]);
export const EMAIL_TONES = Object.freeze(["professional", "friendly", "concise", "confident", "formal", "conversational"]);
export const EMAIL_LENGTHS = Object.freeze(["short", "standard", "detailed"]);
export const EMAIL_OPERATIONS = Object.freeze(["generate", "improve_selection", "shorten", "expand", "subject_lines", "change_tone", "rewrite"]);
export const MAX_GENERATION_TEXT = 10000;

const clip = (value, max = 500) => typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, max) : "";
const clipText = (value, max) => typeof value === "string" ? value.replace(/\r\n?/g, "\n").slice(0, max).trim() : "";
const list = (value, max = 5, size = 240) => Array.isArray(value)
  ? [...new Set(value.filter((item) => typeof item === "string").map((item) => clip(item, size)).filter(Boolean))].slice(0, max)
  : [];

export function normalizeGenerationInput(input = {}) {
  const source = input && typeof input === "object" ? input : {};
  return {
    operation: EMAIL_OPERATIONS.includes(source.operation) ? source.operation : "generate",
    purpose: EMAIL_PURPOSES.includes(source.purpose) ? source.purpose : "introduction",
    tone: EMAIL_TONES.includes(source.tone) ? source.tone : "professional",
    length: EMAIL_LENGTHS.includes(source.length) ? source.length : "standard",
    founderSlug: clip(source.founderSlug, 120), startupSlug: clip(source.startupSlug, 120),
    currentBody: clipText(source.currentBody, MAX_GENERATION_TEXT),
    selectedText: clipText(source.selectedText, 2000),
  };
}

export function validateGenerationInput(input = {}) {
  const source = input && typeof input === "object" ? input : {};
  const errors = {};
  if (source.operation != null && !EMAIL_OPERATIONS.includes(source.operation)) errors.operation = "Choose a supported editing action.";
  if (source.purpose != null && !EMAIL_PURPOSES.includes(source.purpose)) errors.purpose = "Choose a supported email purpose.";
  if (source.tone != null && !EMAIL_TONES.includes(source.tone)) errors.tone = "Choose a supported tone.";
  if (source.length != null && !EMAIL_LENGTHS.includes(source.length)) errors.length = "Choose a supported email length.";
  for (const key of ["founderSlug", "startupSlug"]) {
    if (source[key] != null && (typeof source[key] !== "string" || source[key].length > 120)) errors[key] = "Founder selection is invalid.";
  }
  if (source.currentBody != null && (typeof source.currentBody !== "string" || source.currentBody.length > MAX_GENERATION_TEXT)) errors.currentBody = "The draft is too long to process.";
  if (source.selectedText != null && (typeof source.selectedText !== "string" || source.selectedText.length > 2000)) errors.selectedText = "Select a shorter passage to improve.";
  return { valid: Object.keys(errors).length === 0, errors, input: normalizeGenerationInput(source) };
}

export function sanitizeUserBackground(input = {}) {
  const source = input && typeof input === "object" ? input : {};
  return {
    name: clip(source.name, 120),
    skills: list(source.skills, 6, 60),
    projects: list(source.projects, 3, 240),
    workExperience: list(source.workExperience, 3, 180),
    education: [source.degree, source.branch, source.college].map((part) => clip(part, 100)).filter(Boolean).join(" · "),
    experience: clip(source.experience, 240),
    interests: list(source.interests, 5, 60),
    goals: clip(source.goals, 240),
  };
}

export function sanitizeFounderContext(input = {}) {
  const source = input && typeof input === "object" ? input : {};
  return {
    founderName: clip(source.founderName, 120),
    role: clip(source.role, 120),
    bio: clip(source.bio, 500),
    startupName: clip(source.startupName, 120),
    industry: clip(source.industry, 120),
    description: clip(source.description, 500),
    verifiedFounder: source.verifiedFounder === true,
    verifiedStartup: source.verifiedStartup === true,
    verifiedLink: source.verifiedLink === true,
    matchingSkills: list(source.matchingSkills, 4, 60),
    matchingInterests: list(source.matchingInterests, 3, 60),
    matchingProjects: list(source.matchingProjects, 2, 180),
  };
}

function actionFor(purpose) {
  return {
    internship: "ask whether you would consider me for an internship",
    job: "ask about current or future job opportunities",
    collaboration: "discuss a possible collaboration",
    introduction: "introduce myself and learn more about your work",
  }[purpose];
}

function callToAction(purpose, tone) {
  if (purpose === "internship") return tone === "concise" ? "Would you consider an internship conversation?" : "Would you be open to a brief conversation about internship opportunities?";
  if (purpose === "job") return tone === "concise" ? "Would you be open to discussing potential roles?" : "Would you be open to a brief conversation about current or future roles?";
  if (purpose === "collaboration") return tone === "concise" ? "Would you be open to discussing a possible collaboration?" : "Would you be open to a short conversation about a possible collaboration?";
  return tone === "concise" ? "Would you be open to a short conversation?" : "Would you be open to a brief 15-minute conversation?";
}

function factualDetail(profile, context, length) {
  const skill = context.matchingSkills.find((item) => profile.skills.includes(item)) ?? profile.skills[0] ?? "";
  const project = context.matchingProjects.find((item) => profile.projects.includes(item)) ?? profile.projects[0] ?? "";
  const interest = context.matchingInterests.find((item) => profile.interests.includes(item)) ?? profile.interests[0] ?? "";
  const facts = [], evidence = [];
  if (skill) { facts.push(`My background includes ${skill}.`); evidence.push({ source: "profile", label: "Skill", value: skill }); }
  if (length !== "short" && project) { facts.push(`One project listed on my profile is “${project}.”`); evidence.push({ source: "profile", label: "Project", value: project }); }
  if (length === "detailed" && profile.education) { facts.push(`My education includes ${profile.education}.`); evidence.push({ source: "profile", label: "Education", value: profile.education }); }
  if (length === "detailed" && profile.workExperience.length) { facts.push(`My saved work history includes ${profile.workExperience[0]}.`); evidence.push({ source: "profile", label: "Experience", value: profile.workExperience[0] }); }
  if (length === "detailed" && profile.experience) { facts.push(`I have ${profile.experience} of experience.`); evidence.push({ source: "profile", label: "Experience duration", value: profile.experience }); }
  if (!facts.length && interest) { facts.push(`I’m interested in ${interest}.`); evidence.push({ source: "profile", label: "Interest", value: interest }); }
  return { facts, evidence };
}

export function buildSubjectLines(input, context) {
  const params = normalizeGenerationInput(input);
  const safeContext = sanitizeFounderContext(context);
  const company = safeContext.verifiedStartup && safeContext.verifiedLink ? safeContext.startupName : "";
  const purpose = {
    internship: "Internship inquiry",
    job: "Career inquiry",
    collaboration: "Collaboration idea",
    introduction: "Introduction",
  }[params.purpose];
  const subjects = company
    ? [`${purpose} · ${company}`, `Exploring ${company}`, `A brief introduction to ${company}`]
    : [purpose, "A brief introduction", "A question about your work"];
  return [...new Set(subjects)].slice(0, 3);
}

function compose(input, rawProfile, rawContext) {
  const params = normalizeGenerationInput(input);
  const profile = sanitizeUserBackground(rawProfile);
  const context = sanitizeFounderContext(rawContext);
  const warnings = [];
  if (!profile.name) warnings.push("Your saved profile has no name, so the greeting and sign-off are left generic.");
  if (!profile.skills.length && !profile.projects.length && !profile.workExperience.length && !profile.education) {
    warnings.push("Your profile has little background detail, so the email uses a general introduction.");
  }
  if (!context.verifiedFounder) warnings.push("No verified founder profile was available; founder-specific details were omitted.");
  if (!context.verifiedStartup || !context.verifiedLink) warnings.push("A verified startup and founder link were not both available; company-specific claims were omitted.");
  if (context.verifiedFounder && context.verifiedStartup && context.verifiedLink && !context.industry && !context.description) {
    warnings.push("The verified startup has no industry or description, so its work could not be personalized.");
  }
  if (!context.matchingSkills.length && !context.matchingProjects.length && !context.matchingInterests.length) {
    warnings.push("No specific profile-to-founder overlap was available; no shared connection is claimed.");
  }

  const greeting = context.verifiedFounder && context.founderName
    ? `${params.tone === "friendly" ? "Hi" : "Hello"} ${context.founderName.split(/\s+/)[0]},`
    : params.tone === "friendly" ? "Hi," : "Hello,";
  const intro = profile.name
    ? `I’m ${profile.name}, and I’m reaching out to ${actionFor(params.purpose)}${context.verifiedStartup && context.verifiedLink && context.startupName ? ` at ${context.startupName}` : ""}.`
    : `I’m reaching out to ${actionFor(params.purpose)}${context.verifiedStartup && context.verifiedLink && context.startupName ? ` at ${context.startupName}` : ""}.`;
  const relevance = [], evidence = [];
  if (context.verifiedFounder && context.bio && context.verifiedLink) {
    const founderDetail = context.bio.split(/(?<=[.!?])\s+/)[0]?.trim();
    if (founderDetail && founderDetail.length <= 300) {
      relevance.push(`I came across your founder profile, which notes: “${founderDetail}”`);
      evidence.push({ source: "directory", label: "Founder background", value: founderDetail });
    }
  }
  if (context.verifiedStartup && context.verifiedLink && context.startupName) {
    if (context.role) { relevance.push(`I noticed you’re listed as ${context.role} at ${context.startupName}.`); evidence.push({ source: "directory", label: "Founder role", value: context.role }); }
    if (context.industry) { relevance.push(`I’m interested in ${context.startupName}’s work in ${context.industry}.`); evidence.push({ source: "directory", label: "Startup industry", value: context.industry }); }
    if (context.description && params.length !== "short") { relevance.push(`The directory describes its work as: ${context.description.replace(/[.!?]+$/, "")}.`); evidence.push({ source: "directory", label: "Startup description", value: context.description }); }
  }
  const details = factualDetail(profile, context, params.length);
  evidence.push(...details.evidence);
  const paragraphs = [greeting, intro];
  if (relevance.length || details.facts.length) paragraphs.push([...relevance, ...details.facts].join(" "));
  paragraphs.push(callToAction(params.purpose, params.tone));
  const signoff = profile.name ? `Best regards,\n${profile.name}` : "Best regards";
  if (params.length !== "short" || params.tone !== "concise") paragraphs.push(signoff);
  return { body: paragraphs.join("\n\n"), warnings, evidence, provider: "local" };
}

function trimFiller(text) {
  return text
    .replace(/\bjust wanted to\s+/gi, "")
    .replace(/\bin order to\b/gi, "to")
    .replace(/\b(really|very|actually|incredibly)\s+/gi, "")
    .replace(/!{2,}/g, "!")
    .replace(/[ \t]+([,.;?!])/g, "$1")
    .replace(/[\t ]{2,}/g, " ")
    .trim();
}

function shorten(text) {
  const clean = trimFiller(text);
  const sentences = clean.match(/[^.!?]+[.!?]?/g)?.map((part) => part.trim()).filter(Boolean) ?? [];
  if (sentences.length <= 3) return clean;
  return [sentences[0], sentences.at(-1)].join(" ");
}

export function generateEmail(input, rawProfile = {}, rawContext = {}) {
  const params = normalizeGenerationInput(input);
  const profile = sanitizeUserBackground(rawProfile);
  const context = sanitizeFounderContext(rawContext);
  if (params.operation === "subject_lines") return { ok: true, operation: params.operation, subjectLines: buildSubjectLines(params, context), warnings: [], provider: "local" };
  if (params.operation === "improve_selection") {
    if (!params.selectedText) return { ok: false, error: "Select a passage in the message first.", code: "selection_required" };
    return { ok: true, operation: params.operation, text: trimFiller(params.selectedText), warnings: ["This local edit only cleans wording and punctuation; it does not add facts."], provider: "local" };
  }
  if (params.operation === "shorten") {
    if (!params.currentBody) return { ok: false, error: "Write or generate a message before shortening it.", code: "body_required" };
    return { ok: true, operation: params.operation, text: shorten(params.currentBody), warnings: ["Shortening removes filler or sentences from your current text; review the result before replacing your draft."], provider: "local" };
  }
  if (params.operation === "change_tone" || params.operation === "rewrite") {
    if (!params.currentBody) return { ok: false, error: "Write or generate a message before changing it.", code: "body_required" };
    let text = trimFiller(params.currentBody);
    if (params.operation === "change_tone") {
      if (params.tone === "friendly" || params.tone === "conversational") text = text.replace(/^Hello\b/, "Hi");
      if (params.tone === "formal") text = text.replace(/^Hi\b/, "Dear");
      return { ok: true, operation: params.operation, text, warnings: ["Local tone changes make limited deterministic wording edits. Review the result; your draft’s subject is unchanged."], provider: "local" };
    }
    return { ok: true, operation: params.operation, text, warnings: ["Local rewrite only removes filler and cleans punctuation; it does not add facts."], provider: "local" };
  }
  if (params.operation === "expand") {
    if (!params.currentBody) return { ok: false, error: "Write or generate a message before expanding it.", code: "body_required" };
    const facts = factualDetail(profile, context, "standard");
    const addition = [...facts.facts].reverse().find((fact) => !params.currentBody.toLowerCase().includes(fact.toLowerCase().replace(/[.!?]+$/, "")));
    const ending = params.currentBody.trim().endsWith("?") ? "" : callToAction(params.purpose, params.tone);
    const text = [params.currentBody.trim(), addition, ending].filter(Boolean).join("\n\n");
    const warnings = addition ? [] : ["No new relevant profile detail was available to add; only a polite next step was appended where needed."];
    return { ok: true, operation: params.operation, text, warnings, provider: "local" };
  }
  const generated = compose(params, rawProfile, rawContext);
  return { ok: true, operation: "generate", ...generated, subjectLines: buildSubjectLines(params, context) };
}

/** Provider boundary for a future server-only provider; local is the only active built-in provider. */
export function resolveEmailGenerationProvider(configured = "local", environment = {}) {
  const name = clip(configured, 40).toLowerCase() || "local";
  if (name === "local") return { ok: true, name: "local" };
  if (name === "openai" && !environment.OPENAI_API_KEY) {
    return { ok: false, code: "provider_key_missing", message: "The selected AI provider is missing its server-side API key. Use the local provider or configure the key on the server." };
  }
  if (name === "openai") return { ok: true, name: "openai" };
  return { ok: false, code: "provider_unavailable", message: "That email generation provider is not available. Set EMAIL_GENERATION_PROVIDER=local to use ReachForge’s local generator." };
}
