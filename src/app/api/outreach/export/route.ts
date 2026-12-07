import { createClient } from "@/lib/supabase/server";

const cell = (value: unknown) => {
  let text = typeof value === "string" ? value : value == null ? "" : String(value);
  if (/^[\s\u0000-\u001f]*[=+@-]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
};

export async function GET() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = typeof data?.claims?.sub === "string" ? data.claims.sub : "";
  if (!userId) return new Response("Sign in to export outreach records.", { status: 401 });
  const { data: rows, error } = await supabase.from("outreach_records").select("id,founder_name,startup_name,recipient_email,subject,status,created_at,sent_at,next_follow_up_at").eq("user_id", userId).order("created_at", { ascending: false }).limit(5000);
  if (error || !rows) return new Response("Outreach records could not be exported.", { status: 503 });
  const ids = rows.map((row) => row.id);
  const noteMap = new Map<string, string[]>();
  if (ids.length) {
    const { data: notes } = await supabase.from("outreach_activities").select("outreach_id,note,created_at").eq("user_id", userId).eq("activity_type", "note").in("outreach_id", ids).order("created_at", { ascending: false }).limit(10000);
    for (const note of notes ?? []) if (typeof note.note === "string") noteMap.set(note.outreach_id, [...(noteMap.get(note.outreach_id) ?? []), note.note]);
  }
  const header = ["Founder", "Startup", "Recipient", "Subject", "Status", "Created", "Sent", "Follow-up", "Private notes"];
  const csv = [header, ...rows.map((row) => [row.founder_name, row.startup_name, row.recipient_email, row.subject, row.status, row.created_at, row.sent_at, row.next_follow_up_at, (noteMap.get(row.id) ?? []).join(" | ")])].map((line) => line.map(cell).join(",")).join("\r\n");
  return new Response(`\uFEFF${csv}`, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="reachforge-outreach.csv"', "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } });
}
