"use client";

import { ChipGroup, FormSection, TagField, TextAreaField } from "./fields";
import {
  ARRANGEMENT_OPTIONS,
  DOMAIN_OPTIONS,
  LIMITS,
  OPPORTUNITY_OPTIONS,
  STAGE_ANY,
  STAGE_OPTIONS,
  type PreferencesData,
} from "./onboarding-data";
import type { PreferencesErrors } from "./validation";

type PreferencesStepProps = {
  prefs: PreferencesData;
  onChange: (patch: Partial<PreferencesData>) => void;
  errors: PreferencesErrors;
  touch: (name: keyof PreferencesData) => void;
};

export function PreferencesStep({ prefs, onChange, errors, touch }: PreferencesStepProps) {
  return (
    <div className="rf-ob__fields">
      <FormSection index={1} title="Where and what" blurb="The places and problem areas you’d like to work in.">
        <TagField
          label="Preferred locations"
          name="locations"
          values={prefs.locations}
          onChange={(locations) => onChange({ locations })}
          onTouch={() => touch("locations")}
          max={LIMITS.locationsMax}
          maxLength={LIMITS.locationMaxLength}
          placeholder="Type a city or state, then press Enter"
          suggestions={[]}
          error={errors.locations}
          hint="Add cities or states you would consider. Matching uses locations documented on startup records."
        />
        <ChipGroup
          label="Preferred domains"
          name="domains"
          options={DOMAIN_OPTIONS}
          values={prefs.domains}
          onChange={(domains) => onChange({ domains })}
          onTouch={() => touch("domains")}
          error={errors.domains}
          hint="Choose every area you’d be glad to work in."
        />
      </FormSection>

      <FormSection index={2} title="The kind of role" blurb="Company stage, how you’d work, and how you’d be engaged.">
        <ChipGroup
          label="Preferred startup stage"
          name="stages"
          options={STAGE_OPTIONS}
          values={prefs.stages}
          onChange={(stages) => onChange({ stages })}
          onTouch={() => touch("stages")}
          error={errors.stages}
          exclusive={STAGE_ANY}
        />
        <ChipGroup
          label="Opportunity type"
          name="opportunities"
          options={OPPORTUNITY_OPTIONS}
          values={prefs.opportunities}
          onChange={(opportunities) => onChange({ opportunities })}
          onTouch={() => touch("opportunities")}
          error={errors.opportunities}
        />
        <ChipGroup
          label="Work arrangement"
          name="arrangements"
          options={ARRANGEMENT_OPTIONS}
          values={prefs.arrangements}
          onChange={(arrangements) => onChange({ arrangements })}
          onTouch={() => touch("arrangements")}
          error={errors.arrangements}
        />
      </FormSection>

      <FormSection index={3} title="In your words" blurb="Optional, and often what makes an introduction land.">
        <TextAreaField
          label="Career goals"
          name="goals"
          value={prefs.goals}
          onChange={(v) => onChange({ goals: v })}
          onBlur={() => touch("goals")}
          error={errors.goals}
          optional
          max={LIMITS.goalsMax}
          placeholder="Where do you want this to lead in the next year or two?"
        />
      </FormSection>
    </div>
  );
}
