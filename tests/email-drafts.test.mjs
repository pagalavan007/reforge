import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import test from "node:test";
import {
  cleanDraft, deleteEmailDraft, EMAIL_DRAFT_STATUSES, listEmailDrafts, saveEmailDraft, validateDraft,
  validateStatusTransition,
} from "../src/lib/email-drafts/email-drafts.mjs";

function fakeClient(responses = {}) {
  const calls = [];
  return {
    calls,
    from(table) {
      const call = { table, filters: [], op: "select" };
      calls.push(call);
      const query = {
        select(columns) { call.columns = columns; return query; },
        insert(values) { call.op = "insert"; call.values = values; return query; },
        update(values) { call.op = "update"; call.values = values; return query; },
        delete(options) { call.op = "delete"; call.options = options; return query; },
        eq(column, value) { call.filters.push([column, value]); return query; },
        order(column, options) { call.order = [column, options]; return query; },
        limit(value) { call.limit = value; return query; },
        range(from, to) { call.range = [from, to]; return query; },
        single() { call.single = true; return query; },
        maybeSingle() { call.maybeSingle = true; return query; },
        then(resolve, reject) {
          const response = responses[call.op] ?? { data: call.op === "select" ? [] : { id: "draft-1", ...call.values }, error: null, count: 1 };
          return Promise.resolve(response).then(resolve, reject);
        },
      };
      return query;
    },
  };
}

const good = { recipient_email: "founder@example.com", subject: "An introduction", body: "Hello there.", status: "draft" };

test("draft fields are bounded and unknown states safely become Draft", () => {
  const clean = cleanDraft({ ...good, status: "sent", subject: "x".repeat(400), body: "a\rb" });
  assert.equal(clean.status, "draft");
  assert.equal(clean.subject.length, 300);
  assert.equal(clean.body, "a\nb");
  assert.deepEqual(EMAIL_DRAFT_STATUSES, ["draft", "ready_for_review", "approved"]);
});

test("review and approval require a recipient, subject, and message", () => {
  assert.equal(validateDraft({ ...good, status: "ready_for_review", recipient_email: "", subject: "", body: "" }).valid, false);
  assert.equal(validateDraft({ ...good, status: "approved" }).valid, true);
  assert.equal(validateDraft({ ...good, recipient_email: "not-an-email" }).valid, false);
  assert.equal(validateDraft({ ...good, recipient_email: "" }).valid, true, "a draft may wait for a known address");
});

test("approval follows the review sequence and requires all explicit checklist checks", () => {
  assert.equal(validateStatusTransition("draft", "approved", { recipient: true, facts: true, reviewed: true }).valid, false);
  assert.equal(validateStatusTransition("draft", "ready_for_review").valid, true);
  assert.equal(validateStatusTransition("ready_for_review", "approved", { recipient: true, facts: false, reviewed: true }).valid, false);
  assert.equal(validateStatusTransition("ready_for_review", "approved", { recipient: true, facts: true, reviewed: true }).valid, true);
  assert.equal(validateStatusTransition("approved", "draft").valid, true);
});

test("listing pages through the full owner-scoped draft set", async () => {
  const client = fakeClient({ select: { data: [], error: null } });
  const result = await listEmailDrafts(client, "user-a");
  assert.equal(result.ok, true);
  assert.equal(client.calls[0].table, "outreach_emails");
  assert.deepEqual(client.calls[0].filters, [["user_id", "user-a"]]);
  assert.deepEqual(client.calls[0].order, ["updated_at", { ascending: false }]);
  assert.deepEqual(client.calls[0].range, [0, 999]);
  assert.equal((await listEmailDrafts(client, "")).kind, "session");
});

test("create attaches the authenticated owner and never sends email", async () => {
  const client = fakeClient();
  const result = await saveEmailDraft(client, "user-a", { ...good, founder_name: "Verified Founder" });
  assert.equal(result.ok, true);
  assert.equal(client.calls[0].op, "insert");
  assert.equal(client.calls[0].values.user_id, "user-a");
  assert.equal(client.calls[0].values.recipient_email, good.recipient_email);
  assert.equal(client.calls[0].table, "outreach_emails");
  assert.equal("send" in client.calls[0], false);
});

test("updates and deletes filter by both draft id and authenticated owner", async () => {
  const updateClient = fakeClient();
  const updated = await saveEmailDraft(updateClient, "user-a", good, "draft-1");
  assert.equal(updated.ok, true);
  assert.deepEqual(updateClient.calls[0].filters, [["id", "draft-1"], ["user_id", "user-a"]]);
  assert.equal(updateClient.calls[0].op, "update");

  const deleteClient = fakeClient();
  assert.deepEqual(await deleteEmailDraft(deleteClient, "user-a", "draft-1"), { ok: true });
  assert.deepEqual(deleteClient.calls[0].filters, [["id", "draft-1"], ["user_id", "user-a"]]);
  assert.equal(deleteClient.calls[0].op, "delete");
});

test("migration enforces ownership and the three allowed workflow states", () => {
  const root = fileURLToPath(new URL("..", import.meta.url));
  const sql = readFileSync(`${root}/supabase/migrations/20261207180000_email_studio_drafts.sql`, "utf8");
  assert.match(sql, /enable row level security/i);
  for (const action of ["select", "insert", "update", "delete"]) assert.match(sql, new RegExp(`for ${action} to authenticated`, "i"));
  assert.match(sql, /auth\.uid\(\).*user_id|user_id.*auth\.uid\(\)/is);
  assert.match(sql, /'draft', 'ready_for_review', 'approved'/);
  const workflow = readFileSync(`${root}/supabase/migrations/20261207190000_email_review_workflow.sql`, "utf8");
  assert.match(workflow, /before insert or update/i);
  assert.match(workflow, /review_checklist/i);
  assert.match(workflow, /ready_for_review_at/i);
  assert.match(workflow, /approved_at/i);
  assert.doesNotMatch(sql, /service.role.key|smtp|gmail/i);
});
