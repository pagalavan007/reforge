function clean(value) {
  return value.replace(/\s+/g, " ").trim();
}

function textOrNull(value) {
  const trimmed = value.trim();
  return trimmed || null;
}

/** Maps approved form data to the public.profiles row shape used by the existing upsert flow. */
export function profileFields(profile, normalizeUrl) {
  return {
    full_name: clean(profile.fullName),
    contact_email: textOrNull(profile.contactEmail),
    phone_number: textOrNull(profile.phoneNumber),
    college: clean(profile.college),
    degree: clean(profile.degree),
    branch: clean(profile.branch),
    graduation_year: profile.graduationYear.trim() ? Number(profile.graduationYear) : null,
    skills: profile.skills,
    interests: profile.interests,
    projects: profile.projects,
    work_experience: profile.workExperience,
    experience: textOrNull(profile.experience),
    portfolio_url: normalizeUrl(profile.portfolioUrl),
    github_url: normalizeUrl(profile.githubUrl),
    linkedin_url: normalizeUrl(profile.linkedinUrl),
  };
}
