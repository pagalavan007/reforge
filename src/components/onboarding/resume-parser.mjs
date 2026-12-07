const SKILLS = [
  "JavaScript", "TypeScript", "Python", "Java", "C++", "C#", "Go", "Rust", "Ruby", "PHP", "Swift", "Kotlin", "SQL",
  "HTML", "CSS", "React", "Next.js", "Node.js", "Express", "Django", "Flask", "FastAPI", "Spring Boot", "Angular", "Vue",
  "PostgreSQL", "MySQL", "MongoDB", "Redis", "Firebase", "Supabase", "AWS", "Azure", "Google Cloud", "Docker", "Kubernetes",
  "Terraform", "Git", "Linux", "Machine Learning", "Deep Learning", "TensorFlow", "PyTorch", "Pandas", "NumPy", " scikit-learn",
  "Figma", "Power BI", "Tableau", "Excel", "REST APIs", "GraphQL", "CI/CD", "Jest", "Playwright",
].map((skill) => skill.trim());

const SECTION_NAMES = {
  education: /^(education|academic background|qualifications)\b/i,
  skills: /^(technical skills|skills|technologies|technical toolkit|tools? and technologies)\b/i,
  projects: /^(projects|selected projects|personal projects|academic projects)\b/i,
  work: /^(experience|work experience|professional experience|internships?|employment)\b/i,
  interests: /^(interests|professional interests|areas of interest|research interests)\b/i,
};
const ANY_SECTION = new RegExp(Object.values(SECTION_NAMES).map((r) => r.source).join("|"), "i");

function tidy(value) {
  return value.replace(/\s+/g, " ").replace(/^[-*•\u2022\s]+/, "").trim();
}

function sectionLines(lines, sectionPattern) {
  const start = lines.findIndex((line) => sectionPattern.test(line));
  if (start < 0) return [];
  const heading = lines[start] ?? "";
  const first = heading.replace(sectionPattern, "").replace(/^[:\s-]+/, "");
  const result = first ? [first] : [];
  for (let i = start + 1; i < lines.length && !ANY_SECTION.test(lines[i] ?? ""); i += 1) result.push(lines[i] ?? "");
  return result.map(tidy).filter(Boolean);
}

function distinct(values, max = 10) {
  const seen = new Set();
  return values.map(tidy).filter((value) => {
    const key = value.toLocaleLowerCase();
    if (!value || seen.has(key)) return false;
    seen.add(key);
    return true;
  }).slice(0, max);
}

function findName(lines) {
  for (const line of lines.slice(0, 6)) {
    const candidate = tidy(line).replace(/\|.*$/, "").trim();
    if (candidate.length < 4 || candidate.length > 70 || /@|https?:|\d|resume|curriculum vitae/i.test(candidate)) continue;
    if (/^[\p{L}][\p{L}'’-]*(?:[ ,]+[\p{L}][\p{L}'’-]*){1,4}$/u.test(candidate)) return candidate;
  }
  return "";
}

function extractEducation(lines) {
  const education = sectionLines(lines, SECTION_NAMES.education);
  const source = education.length ? education : lines;
  const degreeLine = source.find((line) => /\b(B\.?\s?Tech|B\.?\s?E\.?|B\.?\s?Sc|BCA|BBA|B\.?\s?Com|M\.?\s?Tech|M\.?\s?E\.?|M\.?\s?Sc|MCA|MBA|Ph\.?D|Bachelor|Master|Diploma)\b/i.test(line)) ?? "";
  const collegeLine = education.find((line) => /\b(university|college|institute|school)\b/i.test(line)) ?? "";
  const yearLine = education.find((line) => /\b(graduat(?:ion|ed)|expected|class of)\b/i.test(line)) ?? "";
  const yearMatch = yearLine.match(/\b(?:expected(?: graduation)?|graduat(?:ion|ed)(?: year)?)\D{0,24}\b(19\d{2}|20\d{2})\b/i)
    ?? yearLine.match(/\b(19\d{2}|20\d{2})\b/g)?.slice(-1)[0]?.match(/(19\d{2}|20\d{2})/);
  const degreeMatch = degreeLine.match(/\b(B\.?\s?Tech|B\.?\s?E\.?|B\.?\s?Sc|BCA|BBA|B\.?\s?Com|M\.?\s?Tech|M\.?\s?E\.?|M\.?\s?Sc|MCA|MBA|Ph\.?D|Bachelor(?:'s)?|Master(?:'s)?|Diploma)\b/i);
  const branchMatch = degreeLine.match(/\b(?:in|of)\s+(.+?)(?:\s*[|,;(]|$)/i);
  return {
    college: tidy(collegeLine.replace(/\s*[|,;].*$/, "")),
    degree: degreeMatch?.[0]?.replace(/\s+/g, " ") ?? "",
    branch: branchMatch?.[1]?.trim() ?? "",
    graduationYear: yearMatch?.[1] ?? "",
  };
}

function extractItems(lines, pattern, max = 8) {
  return distinct(sectionLines(lines, pattern).filter((line) => line.length >= 8 && line.length <= 240), max);
}

export function parseResumeText(rawText) {
  const text = String(rawText ?? "").replace(/\u0000/g, " ").replace(/\r/g, "\n");
  const lines = text.split(/\n+/).map(tidy).filter(Boolean);
  const email = text.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i)?.[0] ?? "";
  const phone = text.match(/(?:\+?\d[\d ()-]{7,}\d)/)?.[0]?.replace(/\s+/g, " ").trim() ?? "";
  const urls = [...text.matchAll(/(?:https?:\/\/)?(?:www\.)?(?:github\.com|linkedin\.com)\/[\w./-]+/gi)].map((match) => match[0].replace(/[),.;]+$/, ""));
  const education = extractEducation(lines);
  const skillsSection = sectionLines(lines, SECTION_NAMES.skills).join(" ");
  const skillCandidates = SKILLS.filter((skill) => {
    const escaped = skill.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp(`(?:^|[^\\p{L}\\p{N}])${escaped}(?:$|[^\\p{L}\\p{N}])`, "iu").test(skillsSection || text);
  });
  const explicitInterests = distinct(sectionLines(lines, SECTION_NAMES.interests).flatMap((line) => line.split(/[,;|]/)), 10)
    .filter((line) => line.length >= 2 && line.length <= 240);
  const projectLines = extractItems(lines, SECTION_NAMES.projects);
  const workLines = extractItems(lines, SECTION_NAMES.work);

  return {
    fullName: findName(lines),
    email,
    phone,
    ...education,
    skills: distinct(skillCandidates, 20),
    projects: projectLines,
    workExperience: workLines,
    interests: explicitInterests,
    githubUrl: urls.find((url) => /github\.com/i.test(url)) ?? "",
    linkedinUrl: urls.find((url) => /linkedin\.com/i.test(url)) ?? "",
    extractedCharacters: text.length,
  };
}
