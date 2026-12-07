"use client";

import { FormSection, TagField, TextAreaField, SelectField, TextField } from "./fields";
import {
  BRANCH_SUGGESTIONS,
  DEGREE_SUGGESTIONS,
  INTEREST_SUGGESTIONS,
  LIMITS,
  SKILL_SUGGESTIONS,
  type ProfileData,
} from "./onboarding-data";
import type { ProfileErrors } from "./validation";

type ProfileStepProps = {
  profile: ProfileData;
  onChange: (patch: Partial<ProfileData>) => void;
  /** Only the errors that should be visible right now. */
  errors: ProfileErrors;
  touch: (name: keyof ProfileData) => void;
  yearOptions: string[];
};

export function ProfileStep({ profile, onChange, errors, touch, yearOptions }: ProfileStepProps) {
  return (
    <div className="rf-ob__fields">
      <FormSection index={1} title="About you" blurb="How founders will address you, and where to reach you.">
        <div className="rf-ob__grid">
          <div className="rf-ob__span2">
            <TextField
              label="Full name"
              name="fullName"
              value={profile.fullName}
              onChange={(v) => onChange({ fullName: v })}
              onBlur={() => touch("fullName")}
              error={errors.fullName}
              autoComplete="name"
              autoCapitalize="words"
              placeholder="Your full name"
            />
          </div>
          <TextField
            label="Contact email"
            name="contactEmail"
            value={profile.contactEmail}
            onChange={(v) => onChange({ contactEmail: v })}
            onBlur={() => touch("contactEmail")}
            error={errors.contactEmail}
            optional
            inputMode="email"
            autoCapitalize="none"
            placeholder="name@example.com"
          />
          <TextField
            label="Phone number"
            name="phoneNumber"
            value={profile.phoneNumber}
            onChange={(v) => onChange({ phoneNumber: v })}
            onBlur={() => touch("phoneNumber")}
            error={errors.phoneNumber}
            optional
            inputMode="tel"
            autoCapitalize="none"
            placeholder="+91 98765 43210"
          />
        </div>
      </FormSection>

      <FormSection index={2} title="Education" blurb="Where you study, and when you finish.">
        <div className="rf-ob__grid">
          <div className="rf-ob__span2">
            <TextField
              label="College / University"
              name="college"
              value={profile.college}
              onChange={(v) => onChange({ college: v })}
              onBlur={() => touch("college")}
              error={errors.college}
              autoComplete="organization"
              autoCapitalize="words"
              placeholder="Where you study or studied"
            />
          </div>
          <TextField
            label="Degree"
            name="degree"
            value={profile.degree}
            onChange={(v) => onChange({ degree: v })}
            onBlur={() => touch("degree")}
            error={errors.degree}
            suggestions={DEGREE_SUGGESTIONS}
            placeholder="e.g. B.Tech"
          />
          <TextField
            label="Department / Branch"
            name="branch"
            value={profile.branch}
            onChange={(v) => onChange({ branch: v })}
            onBlur={() => touch("branch")}
            error={errors.branch}
            suggestions={BRANCH_SUGGESTIONS}
            autoCapitalize="words"
            placeholder="e.g. Computer Science"
          />
          <SelectField
            label="Graduation year"
            name="graduationYear"
            value={profile.graduationYear}
            options={yearOptions}
            placeholder="Select a year"
            onChange={(v) => {
              onChange({ graduationYear: v });
              touch("graduationYear");
            }}
            onBlur={() => touch("graduationYear")}
            error={errors.graduationYear}
          />
        </div>
      </FormSection>

      <FormSection index={3} title="Skills and interests" blurb="What you can build, and what you care about building.">
        <div className="rf-ob__grid">
          <div className="rf-ob__span2">
            <TagField
              label="Technical skills"
              name="skills"
              values={profile.skills}
              onChange={(skills) => onChange({ skills })}
              onTouch={() => touch("skills")}
              max={LIMITS.skillsMax}
              placeholder="Type a skill and press Enter"
              suggestions={SKILL_SUGGESTIONS}
              error={errors.skills}
              hint="Languages, frameworks, tools. Add as many as you like."
            />
          </div>
          <div className="rf-ob__span2">
            <TagField
              label="Areas of interest"
              name="interests"
              values={profile.interests}
              onChange={(interests) => onChange({ interests })}
              onTouch={() => touch("interests")}
              max={LIMITS.interestsMax}
              placeholder="Industries or problems you care about"
              suggestions={INTEREST_SUGGESTIONS}
              error={errors.interests}
            />
          </div>
        </div>
      </FormSection>

      <FormSection index={4} title="Experience and links" blurb="Proof of work. A founder will look here before replying.">
        <div className="rf-ob__grid">
          <div className="rf-ob__span2">
            <TagField
              label="Projects"
              name="projects"
              values={profile.projects}
              onChange={(projects) => onChange({ projects })}
              onTouch={() => touch("projects")}
              max={10}
              maxLength={240}
              placeholder="Add a project summary"
              suggestions={[]}
              error={errors.projects}
              hint="Review project suggestions from your resume and keep only what is accurate."
            />
          </div>
          <div className="rf-ob__span2">
            <TagField
              label="Work experience and internships"
              name="workExperience"
              values={profile.workExperience}
              onChange={(workExperience) => onChange({ workExperience })}
              onTouch={() => touch("workExperience")}
              max={10}
              maxLength={240}
              placeholder="Add a role, company and dates"
              suggestions={[]}
              error={errors.workExperience}
              hint="Keep only roles that accurately describe your experience."
            />
          </div>
          <div className="rf-ob__span2">
            <TextAreaField
              label="Experience"
              name="experience"
              value={profile.experience}
              onChange={(v) => onChange({ experience: v })}
              onBlur={() => touch("experience")}
              error={errors.experience}
              optional
              max={LIMITS.experienceMax}
              placeholder="Internships, projects or roles worth a founder’s attention"
            />
          </div>
          <div className="rf-ob__span2">
            <TextField
              label="Portfolio URL"
              name="portfolioUrl"
              value={profile.portfolioUrl}
              onChange={(v) => onChange({ portfolioUrl: v })}
              onBlur={() => touch("portfolioUrl")}
              error={errors.portfolioUrl}
              optional
              inputMode="url"
              autoCapitalize="none"
              placeholder="https://yourname.dev"
            />
          </div>
          <TextField
            label="GitHub URL"
            name="githubUrl"
            value={profile.githubUrl}
            onChange={(v) => onChange({ githubUrl: v })}
            onBlur={() => touch("githubUrl")}
            error={errors.githubUrl}
            optional
            inputMode="url"
            autoCapitalize="none"
            placeholder="github.com/username"
          />
          <TextField
            label="LinkedIn URL"
            name="linkedinUrl"
            value={profile.linkedinUrl}
            onChange={(v) => onChange({ linkedinUrl: v })}
            onBlur={() => touch("linkedinUrl")}
            error={errors.linkedinUrl}
            optional
            inputMode="url"
            autoCapitalize="none"
            placeholder="linkedin.com/in/username"
          />
        </div>
      </FormSection>
    </div>
  );
}
