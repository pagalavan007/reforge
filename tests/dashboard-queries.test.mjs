import assert from "node:assert/strict";
import test from "node:test";
import {
  DASHBOARD_SCHEMA,
  classifySupabaseError,
  fetchDashboardStats,
  fetchRecentOutreach,
  normalizeStatus,
} from "../src/components/dashboard/dashboard-queries.mjs";

/** A stand-in for the Supabase query builder that records every call and answers from `handler`. */
function fakeClient(handler) {
  const calls = [];
  return {
    calls,
    from(table) {
      const call = { table, select: null, filters: [], order: null, limit: null };
      calls.push(call);
      const builder = {
        select(columns, options) {
          call.select = { columns, options };
          return builder;
        },
        eq(column, value) {
          call.filters.push(["eq", column, value]);
          return builder;
        },
        in(column, values) {
          call.filters.push(["in", column, values]);
          return builder;
        },
        not(column, operator, value) {
          call.filters.push(["not", column, operator, value]);
          return builder;
        },
        lte(column, value) {
          call.filters.push(["lte", column, value]);
          return builder;
        },
        order(column, options) {
          call.order = [column, options];
          return builder;
        },
        limit(n) {
          call.limit = n;
          return builder;
        },
        then(resolve, reject) {
          return Promise.resolve(handler(call)).then(resolve, reject);
        },
      };
      return builder;
    },
  };
}

const O = DASHBOARD_SCHEMA.outreach;
const missingTable = { code: "PGRST205", message: "Could not find the table 'public.outreach_records' in the schema cache" };

test("classifies Supabase errors", () => {
  assert.equal(classifySupabaseError({ code: "PGRST205", message: "x" }), "unavailable");
  assert.equal(classifySupabaseError({ code: "42P01", message: 'relation "founders" does not exist' }), "unavailable");
  assert.equal(classifySupabaseError({ code: "42703", message: "column foo does not exist" }), "unavailable");
  assert.equal(classifySupabaseError({ code: "PGRST301", message: "JWT expired" }), "session");
  assert.equal(classifySupabaseError({ status: 401, message: "nope" }), "session");
  assert.equal(classifySupabaseError({ code: "XX000", message: "boom" }), "error");
  assert.equal(classifySupabaseError(null), "error");
});

test("normalizes stored status values", () => {
  assert.equal(normalizeStatus("Draft"), "drafted");
  assert.equal(normalizeStatus("sent"), "sent");
  assert.equal(normalizeStatus(" REPLIED "), "replied");
  assert.equal(normalizeStatus("follow_up"), "follow_up");
  assert.equal(normalizeStatus("approved"), "approved");
  assert.equal(normalizeStatus("bounced"), "other");
  assert.equal(normalizeStatus(null), "other");
});

test("outreach stats queries are head-only and scoped to the signed-in user", async () => {
  const client = fakeClient(() => ({ count: 3, error: null }));
  await fetchDashboardStats(client, "user-a");
  assert.equal(client.calls.length, 6);
  for (const call of client.calls) {
    assert.deepEqual(call.select.options, { count: "exact", head: true });
    assert.ok(call.filters.some(([op, col, val]) => op === "eq" && val === "user-a" && /user_id/.test(col)));
  }
  const drafted = client.calls.find((c) => c.filters.some(([op, , v]) => op === "in" && v.includes("draft")));
  assert.deepEqual(drafted.filters.find(([op]) => op === "in")[2], O.draftedStatuses);
  const sent = client.calls.find((c) => c.filters.some(([op, col]) => op === "not" && col === O.sentAtColumn));
  assert.ok(sent);
});

test("a real zero stays zero, and a missing table is unavailable, not zero", async () => {
  const empty = await fetchDashboardStats(fakeClient(() => ({ count: 0, error: null })), "user-a");
  assert.deepEqual(empty.sent, { state: "ok", value: 0 });

  const mixed = await fetchDashboardStats(
    fakeClient((call) => (call.filters.some(([op, column]) => op === "not" && column === O.sentAtColumn) ? { count: null, error: missingTable } : { count: 2, error: null })),
    "user-a",
  );
  assert.deepEqual(mixed.drafted, { state: "ok", value: 2 });
  assert.deepEqual(mixed.sent, { state: "unavailable" });
});

test("a thrown or malformed response becomes an error state", async () => {
  const thrown = await fetchDashboardStats(fakeClient(() => { throw new Error("network"); }), "user-a");
  assert.deepEqual(thrown.drafted, { state: "error" });
  const malformed = await fetchDashboardStats(fakeClient(() => ({ count: null, error: null })), "user-a");
  assert.deepEqual(malformed.sent, { state: "error" });
  const expired = await fetchDashboardStats(fakeClient(() => ({ count: null, error: { code: "PGRST301", message: "JWT expired" } })), "user-a");
  assert.deepEqual(expired.replies, { state: "session" });
});

test("one user's counts never include another user's rows", async () => {
  const rows = [
    { user_id: "user-a", status: "sent", sent_at: "2026-12-01T00:00:00Z" },
    { user_id: "user-a", status: "draft" },
    { user_id: "user-b", status: "replied", sent_at: "2026-12-01T00:00:00Z" },
    { user_id: "user-b", status: "follow_up", sent_at: "2026-12-02T00:00:00Z" },
    { user_id: "user-b", status: "sent", sent_at: "2026-12-03T00:00:00Z" },
  ];
  const handler = (call) => {
    let result = call.table === O.table ? rows : [];
    for (const [op, col, val] of call.filters) {
      result = result.filter((r) => (op === "eq" ? r[col] === val : op === "in" ? val.includes(r[col]) : op === "not" ? r[col] != null : true));
    }
    return { count: result.length, error: null };
  };
  const a = await fetchDashboardStats(fakeClient(handler), "user-a");
  const b = await fetchDashboardStats(fakeClient(handler), "user-b");
  assert.deepEqual([a.drafted.value, a.sent.value, a.replies.value], [1, 1, 0]);
  assert.deepEqual([b.drafted.value, b.sent.value, b.replies.value], [0, 3, 1]);
});

test("recent outreach is newest first, limited, scoped and mapped without inventing values", async () => {
  const client = fakeClient(() => ({
    error: null,
    data: [
      { id: 7, founder_name: "Priya Nair", subject: "Hello from a builder", status: "replied", updated_at: "2026-12-05T10:00:00Z" },
      { id: 6, founder_name: "  ", subject: null, status: "weird", updated_at: "not a date" },
    ],
  }));
  const result = await fetchRecentOutreach(client, "user-a");
  const call = client.calls[0];
  assert.equal(call.table, O.table);
  assert.deepEqual(call.order, [O.dateColumn, { ascending: false }]);
  assert.equal(call.limit, 5);
  assert.deepEqual(call.filters, [["eq", O.userColumn, "user-a"]]);
  assert.equal(result.state, "ok");
  assert.deepEqual(result.items[0], {
    id: "7",
    founderName: "Priya Nair",
    subject: "Hello from a builder",
    status: "replied",
    occurredAt: "2026-12-05T10:00:00.000Z",
  });
  assert.deepEqual(result.items[1], { id: "6", founderName: null, subject: null, status: "other", occurredAt: null });
});

test("recent outreach: no rows is an empty list, missing table is unavailable, errors are reported", async () => {
  assert.deepEqual(await fetchRecentOutreach(fakeClient(() => ({ data: [], error: null })), "u"), { state: "ok", items: [] });
  assert.deepEqual(await fetchRecentOutreach(fakeClient(() => ({ data: null, error: missingTable })), "u"), { state: "unavailable" });
  assert.deepEqual(await fetchRecentOutreach(fakeClient(() => ({ data: null, error: { code: "XX000", message: "boom" } })), "u"), { state: "error" });
  assert.deepEqual(await fetchRecentOutreach(fakeClient(() => { throw new Error("offline"); }), "u"), { state: "error" });
});
