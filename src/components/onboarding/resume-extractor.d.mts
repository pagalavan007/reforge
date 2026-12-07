export type ResumeSuggestions = {
  fullName: string;
  email: string;
  phone: string;
  college: string;
  degree: string;
  branch: string;
  graduationYear: string;
  skills: string[];
  projects: string[];
  workExperience: string[];
  interests: string[];
  githubUrl: string;
  linkedinUrl: string;
  extractedCharacters: number;
};
export class ResumeExtractionError extends Error { code: string; causeType: string; }
export function extractResume(file: File, kind: "pdf" | "docx"): Promise<ResumeSuggestions>;
