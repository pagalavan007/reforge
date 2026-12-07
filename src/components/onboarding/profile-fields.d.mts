import type { ProfileData } from "./onboarding-data";
export function profileFields(profile: ProfileData, normalizeUrl: (value: string) => string | null): Record<string, unknown>;
