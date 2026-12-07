/**
 * Onboarding data model, option lists and limits (Set 5A, saved to Supabase in Set 5B).
 * Everything here is plain data: no React, no browser APIs, no network. The flow keeps it in component
 * state and saves it through ./profile-storage.ts. The option lists below must match the CHECK
 * constraints in supabase/migrations/20261207120000_onboarding_profiles_and_resumes.sql.
 */

/** Set to false to let people continue without a resume. */
export const RESUME_REQUIRED = true;

export const RESUME_MAX_BYTES = 5 * 1024 * 1024; // 5 MB
export const RESUME_MAX_LABEL = "5 MB";

export const STEPS = [
  { id: "resume", label: "Resume", title: "Share your resume", blurb: "Start with the document that tells your story." },
  { id: "profile", label: "Profile", title: "Your professional profile", blurb: "The facts founders will look for first." },
  { id: "preferences", label: "Preferences", title: "What you’re looking for", blurb: "So we can point you at the right founders." },
  { id: "review", label: "Review", title: "Review and confirm", blurb: "One last look before you continue." },
] as const;

export type StepId = (typeof STEPS)[number]["id"];

export const LIMITS = {
  collegeMax: 120,
  degreeMax: 60,
  branchMax: 80,
  tagMax: 40,
  skillsMax: 20,
  interestsMax: 10,
  experienceMax: 600,
  goalsMax: 500,
  locationsMax: 8,
  locationMaxLength: 80,
  urlMax: 200,
} as const;

export const DOMAIN_OPTIONS = [
  "Full Stack",
  "Frontend",
  "Backend",
  "AI / ML",
  "Data Science",
  "Data Engineering",
  "Cybersecurity",
  "Cloud & DevOps",
  "Mobile",
  "Product Management",
  "UI / UX Design",
  "Blockchain",
  "Embedded & IoT",
  "Quality & Testing",
] as const;

export const STAGE_ANY = "Open to any stage";
export const STAGE_OPTIONS = ["Pre-seed", "Seed", "Series A", "Series B and later", STAGE_ANY] as const;

export const OPPORTUNITY_OPTIONS = ["Internship", "Full-time", "Part-time", "Freelance / contract", "Mentorship"] as const;

export const ARRANGEMENT_OPTIONS = ["Remote", "Hybrid", "On-site", "Flexible"] as const;

export const DEGREE_SUGGESTIONS = [
  "B.Tech", "B.E.", "B.Sc", "BCA", "B.Com", "BBA", "M.Tech", "M.E.", "M.Sc", "MCA", "MBA", "PhD", "Diploma",
] as const;

export const BRANCH_SUGGESTIONS = [
  "Computer Science and Engineering",
  "Information Technology",
  "Artificial Intelligence and Data Science",
  "Electronics and Communication",
  "Electrical Engineering",
  "Mechanical Engineering",
  "Civil Engineering",
  "Business Administration",
] as const;

export const SKILL_SUGGESTIONS = [
  "JavaScript", "TypeScript", "React", "Node.js", "Python", "Java", "SQL", "Docker", "AWS", "Machine Learning", "Figma", "Git",
] as const;

export const INTEREST_SUGGESTIONS = [
  "Fintech", "HealthTech", "AgriTech", "EdTech", "SaaS", "Climate", "Developer tools", "E-commerce", "Open source",
] as const;

export type ResumeFile = {
  name: string;
  size: number;
  /** "pdf" or "docx", decided by the validator. */
  kind: "pdf" | "docx";
};

export type ProfileData = {
  fullName: string;
  contactEmail: string;
  phoneNumber: string;
  college: string;
  degree: string;
  branch: string;
  graduationYear: string;
  skills: string[];
  interests: string[];
  projects: string[];
  workExperience: string[];
  experience: string;
  portfolioUrl: string;
  githubUrl: string;
  linkedinUrl: string;
};

export type PreferencesData = {
  domains: string[];
  stages: string[];
  opportunities: string[];
  arrangements: string[];
  goals: string;
  locations: string[];
};

export type OnboardingData = {
  profile: ProfileData;
  preferences: PreferencesData;
};

export function createInitialData(fullName = ""): OnboardingData {
  return {
    profile: {
      fullName,
      contactEmail: "",
      phoneNumber: "",
      college: "",
      degree: "",
      branch: "",
      graduationYear: "",
      skills: [],
      interests: [],
      projects: [],
      workExperience: [],
      experience: "",
      portfolioUrl: "",
      githubUrl: "",
      linkedinUrl: "",
    },
    preferences: { domains: [], stages: [], opportunities: [], arrangements: [], goals: "", locations: [] },
  };
}
