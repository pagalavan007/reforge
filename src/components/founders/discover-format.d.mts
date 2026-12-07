export type VerificationTone = "verified" | "review" | "unverified";

export function safeHttpUrl(value: unknown): string | null;
export function uniqueSafeUrls(list: unknown): string[];
export function urlLabel(value: unknown): string;
export function joinPlace(...parts: Array<string | null | undefined>): string | null;
export function formatVerifiedDate(iso: string | null | undefined): string | null;
export function verificationInfo(status: string | null | undefined): { label: string; tone: VerificationTone };
export function fieldLabel(key: string): string;
export function countVerified(statuses: Array<string | null | undefined>): number;
