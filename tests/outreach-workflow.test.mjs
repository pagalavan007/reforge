import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { canTransitionOutreach, normalizeFollowUpDate, OUTREACH_STATUSES, OUTREACH_TRANSITIONS } from "../src/lib/outreach-tracker/workflow.mjs";

test("the six tracker states have explicit, deterministic transitions", () => {
  assert.deepEqual(OUTREACH_STATUSES, ["draft", "approved", "sent", "replied", "follow_up", "closed"]);
  assert.equal(canTransitionOutreach("approved", "sent"), true);
  assert.equal(canTransitionOutreach("sent", "replied"), true);
  assert.equal(canTransitionOutreach("sent", "follow_up"), true);
  assert.equal(canTransitionOutreach("follow_up", "sent"), true, "a later manually sent follow-up may be recorded");
  assert.equal(canTransitionOutreach("draft", "sent"), false);
  assert.equal(canTransitionOutreach("approved", "replied"), false);
  assert.equal(canTransitionOutreach("closed", "sent"), false);
  assert.equal(OUTREACH_TRANSITIONS.closed.includes("draft"), true, "closed records can be reopened for editing");
});

test("follow-up dates validate calendar dates and allow explicit cancellation", () => {
  assert.deepEqual(normalizeFollowUpDate("2026-12-25"), { valid: true, value: "2026-12-25T00:00:00.000Z" });
  assert.deepEqual(normalizeFollowUpDate(""), { valid: true, value: null });
  assert.equal(normalizeFollowUpDate("2026-02-30").valid, false);
  assert.equal(normalizeFollowUpDate("yesterday").valid, false);
});

test("tracker schema links approved email drafts and protects both private tables", () => {
  const root = fileURLToPath(new URL("..", import.meta.url));
  const sql = readFileSync(`${root}/supabase/migrations/20261207200000_outreach_tracker.sql`, "utf8");
  const actions = readFileSync(`${root}/src/app/(app)/outreach/actions.ts`, "utf8");
  const studio = readFileSync(`${root}/src/components/email-studio/EmailStudio.tsx`, "utf8");
  assert.match(sql, /draft_id uuid unique references public\.outreach_emails/i);
  assert.match(sql, /Only your approved email drafts can be added/i);
  assert.match(sql, /enable row level security/i);
  assert.match(sql, /auth\.uid\(\).*user_id/is);
  assert.match(sql, /outreach_activities_note_insert_own/i);
  assert.match(sql, /next_follow_up_at/i);
  assert.match(sql, /status_changed/i);
  assert.match(sql, /create trigger rf_outreach_records_validate before insert or update/i);
  assert.match(sql, /unique references public\.outreach_emails/i);
  assert.match(sql, /new\.sent_at := coalesce\(old\.sent_at, now\(\)\)/i);
  assert.match(actions, /auth\.getClaims\(\)/);
  assert.match(actions, /\.eq\("user_id", userId\)/);
  assert.match(actions, /canTransitionOutreach\(/);
  assert.match(actions, /normalizeFollowUpDate\(/);
  assert.doesNotMatch(actions, /SUPABASE_SERVICE_ROLE_KEY|service.role.key/i);
  assert.match(studio, /addApprovedDraftToTracker/);
});
