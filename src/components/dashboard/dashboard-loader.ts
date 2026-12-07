import type { SupabaseClient } from "@supabase/supabase-js";
import { loadProfile, type LoadResult } from "@/components/onboarding/profile-storage";
import type { DashboardStats, RecentOutreachItem, SectionState } from "./dashboard-data";
import {
  fetchDashboardStats,
  fetchRecentOutreach,
  type CountResult,
} from "./dashboard-queries.mjs";

export type DashboardData = {
  profile: LoadResult;
  stats: SectionState<DashboardStats>;
  recent: SectionState<RecentOutreachItem[]>;
  /** True when any read was refused because the sign-in is no longer valid. The page sends the person to sign in. */
  sessionExpired: boolean;
};

const STATS_ERROR = "We couldn’t load your outreach numbers right now. Please try again in a moment.";
const RECENT_ERROR = "We couldn’t load your recent outreach right now. Please try again in a moment.";
const RECENT_UNAVAILABLE = "Your outreach history will appear here once outreach tracking is set up for your account.";

function countOrNull(result: CountResult): number | null {
  return result.state === "ok" ? result.value : null;
}

/**
 * One round of reads for the whole dashboard: profile, three tracked outreach counts and the newest few emails, all in
 * parallel and all as the signed-in person. Each section degrades on its own, so a missing table or a
 * failed read in one place never blanks the rest of the page.
 */
export async function loadDashboardData(supabase: SupabaseClient, userId: string): Promise<DashboardData> {
  const [profile, stats, recent] = await Promise.all([
    loadProfile(supabase, userId).catch(
      (): LoadResult => ({ ok: false, message: "We couldn’t reach the server. Check your connection and try again." }),
    ),
    fetchDashboardStats(supabase, userId),
    fetchRecentOutreach(supabase, userId),
  ]);

  const outreachStates = [stats.drafted.state, stats.sent.state, stats.replies.state, stats.followUpsDue.state, stats.savedFounders.state, stats.discoveredFounderEmails.state];
  const sessionExpired = outreachStates.includes("session") || recent.state === "session";

  let statsState: SectionState<DashboardStats>;
  if (outreachStates.every((state) => state === "error")) {
    statsState = { status: "error", message: STATS_ERROR };
  } else {
    statsState = {
      status: "ready",
      data: {
        drafted: countOrNull(stats.drafted),
        sent: countOrNull(stats.sent),
        replies: countOrNull(stats.replies),
        followUpsDue: countOrNull(stats.followUpsDue),
        savedFounders: countOrNull(stats.savedFounders),
        discoveredFounderEmails: countOrNull(stats.discoveredFounderEmails),
      },
    };
  }

  let recentState: SectionState<RecentOutreachItem[]>;
  if (recent.state === "ok") recentState = { status: "ready", data: recent.items };
  else if (recent.state === "unavailable") recentState = { status: "unavailable", message: RECENT_UNAVAILABLE };
  else recentState = { status: "error", message: RECENT_ERROR };

  return { profile, stats: statsState, recent: recentState, sessionExpired };
}
