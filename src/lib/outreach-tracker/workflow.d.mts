import type { OutreachStatus } from "@/app/(app)/outreach/actions";
export const OUTREACH_STATUSES: readonly OutreachStatus[];
export const OUTREACH_TRANSITIONS: Readonly<Record<OutreachStatus, readonly OutreachStatus[]>>;
export function canTransitionOutreach(previous: OutreachStatus, next: OutreachStatus): boolean;
export function normalizeFollowUpDate(value: unknown): { valid: boolean; value: string | null };
