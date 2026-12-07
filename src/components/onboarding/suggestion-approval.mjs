export const SUGGESTION_LIST_LIMITS = {
  skills: { maxItems: 20, maxItemLength: 40, label: "Technical skills", newlineOnly: false },
  interests: { maxItems: 10, maxItemLength: 40, label: "Areas of interest", newlineOnly: false },
  projects: { maxItems: 10, maxItemLength: 240, label: "Projects", newlineOnly: true },
  workExperience: { maxItems: 10, maxItemLength: 240, label: "Work experience and internships", newlineOnly: true },
};

const SCALAR_MAP = {
  fullName: "fullName",
  email: "contactEmail",
  phone: "phoneNumber",
  college: "college",
  degree: "degree",
  branch: "branch",
  graduationYear: "graduationYear",
  githubUrl: "githubUrl",
  linkedinUrl: "linkedinUrl",
};

const LIST_MAP = {
  skills: "skills",
  projects: "projects",
  workExperience: "workExperience",
  interests: "interests",
};

function unique(values) {
  const seen = new Set();
  return values.map((value) => String(value).replace(/\s+/g, " ").trim()).filter((value) => {
    const key = value.toLocaleLowerCase();
    if (!value || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function normalizeSocialUrl(raw, kind) {
  const value = String(raw ?? "").trim();
  if (!value || /\s/.test(value)) return null;
  const hasScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(value);
  if (hasScheme && !/^https?:\/\//i.test(value)) return null;
  try {
    const url = new URL(hasScheme ? value : `https://${value}`);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    if (url.username || url.password) return null;
    const host = url.hostname.toLowerCase();
    const segments = url.pathname.split("/").filter(Boolean);
    if (segments.length < 1) return null;
    if (kind === "github" && host !== "github.com" && host !== "www.github.com") return null;
    if (kind === "linkedin" && host !== "linkedin.com" && !host.endsWith(".linkedin.com")) return null;
    const normalized = url.pathname === "/" && !url.search && !url.hash ? url.origin : url.href;
    return normalized.length <= 200 ? normalized : null;
  } catch {
    return null;
  }
}

export function parseSuggestionList(target, raw) {
  const config = SUGGESTION_LIST_LIMITS[target];
  const splitter = config?.newlineOnly ? /\n+/ : /[\n,]+/;
  return unique(String(raw ?? "").split(splitter));
}

function validateScalarValue(target, rawValue) {
  const value = String(rawValue ?? "").replace(/\s+/g, " ").trim();
  if (!value) return { value: "", error: undefined };

  switch (target) {
    case "fullName":
      if (value.length < 2 || value.length > 80) {
        return { value, error: "Full name must be between 2 and 80 characters." };
      }
      return { value, error: undefined };
    case "contactEmail":
      if (value.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value)) {
        return { value, error: "Enter a valid contact email address (254 characters or fewer)." };
      }
      return { value, error: undefined };
    case "phoneNumber":
      if (value.length > 40) {
        return { value, error: "Keep the phone number to 40 characters or fewer." };
      }
      return { value, error: undefined };
    case "college":
      if (value.length < 2 || value.length > 120) {
        return { value, error: "College or university must be between 2 and 120 characters." };
      }
      return { value, error: undefined };
    case "degree":
      if (value.length < 2 || value.length > 60) {
        return { value, error: "Degree must be between 2 and 60 characters." };
      }
      return { value, error: undefined };
    case "branch":
      if (value.length < 2 || value.length > 80) {
        return { value, error: "Department / branch must be between 2 and 80 characters." };
      }
      return { value, error: undefined };
    case "graduationYear": {
      const year = Number(value);
      if (!/^\d{4}$/.test(value) || year < 2000 || year > 2100) {
        return { value, error: "Graduation year must be a 4-digit year between 2000 and 2100." };
      }
      return { value, error: undefined };
    }
    case "githubUrl": {
      const normalized = normalizeSocialUrl(value, "github");
      if (!normalized) {
        return { value, error: "Enter a valid GitHub profile URL (200 characters or fewer), like github.com/username." };
      }
      return { value: normalized, error: undefined };
    }
    case "linkedinUrl": {
      const normalized = normalizeSocialUrl(value, "linkedin");
      if (!normalized) {
        return { value, error: "Enter a valid LinkedIn profile URL (200 characters or fewer), like linkedin.com/in/username." };
      }
      return { value: normalized, error: undefined };
    }
    default:
      return { value, error: undefined };
  }
}

/**
 * Validates and builds approved profile updates without silently discarding excess list items.
 * Returned errors describe exactly what exceeds database limits so the user can edit or trim items.
 */
export function validateApprovedSuggestions(profile, suggestions, edits, approved) {
  const patch = {};
  const errors = {};
  const listCounts = {};

  for (const [source, target] of Object.entries(SCALAR_MAP)) {
    if (!approved[target] || String(profile[target] ?? "").trim()) continue;
    const raw = edits[target] ?? suggestions[source] ?? "";
    const checked = validateScalarValue(target, raw);
    if (!checked.value) continue;
    if (checked.error) {
      errors[target] = checked.error;
    } else {
      patch[target] = checked.value;
    }
  }

  for (const [source, target] of Object.entries(LIST_MAP)) {
    const config = SUGGESTION_LIST_LIMITS[target];
    const current = unique(profile[target] ?? []);
    const raw = edits[target] ?? (suggestions[source] ?? []).join("\n");
    const proposed = parseSuggestionList(target, raw);
    const merged = unique([...current, ...proposed]);
    const newItemsCount = merged.length - current.length;
    const longestItem = proposed.reduce((maxLen, item) => Math.max(maxLen, item.length), 0);

    listCounts[target] = {
      current: current.length,
      proposed: proposed.length,
      merged: merged.length,
      maxItems: config.maxItems,
      maxItemLength: config.maxItemLength,
      longestItem,
    };

    if (!approved[target]) continue;

    if (longestItem > config.maxItemLength) {
      errors[target] = `Each item in ${config.label.toLowerCase()} must be ${config.maxItemLength} characters or fewer (longest item is ${longestItem} characters). Shorten or remove it before applying.`;
      continue;
    }

    if (merged.length > config.maxItems) {
      const excess = merged.length - config.maxItems;
      errors[target] =
        current.length > 0
          ? `You already have ${current.length} ${config.label.toLowerCase()} and adding ${newItemsCount} makes ${merged.length}. The limit is ${config.maxItems} — remove at least ${excess} item${excess === 1 ? "" : "s"} below.`
          : `You selected ${merged.length} ${config.label.toLowerCase()}, which exceeds the limit of ${config.maxItems}. Remove at least ${excess} item${excess === 1 ? "" : "s"} below.`;
      continue;
    }

    if (newItemsCount > 0) {
      patch[target] = merged;
    }
  }

  return {
    valid: Object.keys(errors).length === 0,
    patch,
    errors,
    listCounts,
  };
}

/** Build only explicit approvals. Scalars never replace existing values; lists preserve approved items for validation. */
export function buildApprovedProfilePatch(profile, suggestions, edits, approved) {
  const { patch, errors } = validateApprovedSuggestions(profile, suggestions, edits, approved);
  // Preserve list items in the returned patch when called directly so callers/validators see them instead of silent drops.
  for (const [source, target] of Object.entries(LIST_MAP)) {
    if (!approved[target] || patch[target] || !errors[target]) continue;
    const current = unique(profile[target] ?? []);
    const raw = edits[target] ?? (suggestions[source] ?? []).join("\n");
    const merged = unique([...current, ...parseSuggestionList(target, raw)]);
    if (merged.length > current.length) patch[target] = merged;
  }
  return patch;
}
