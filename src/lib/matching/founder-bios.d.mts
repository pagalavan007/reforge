import type { DirectoryFounderCard } from "@/types/directory";

type FounderBioRow = { id: string; bio: string | null };
type FounderBioQuery = PromiseLike<{ data: FounderBioRow[] | null; error: unknown }>;
type FounderBioSupabase = {
  from(table: "directory_founders"): {
    select(columns: "id, bio"): {
      in(column: "id", values: string[]): FounderBioQuery;
    };
  };
};

export function loadFounderBios(supabase: FounderBioSupabase, founderIds: readonly string[]): Promise<{
  ok: boolean;
  bios: Record<string, string | null>;
  missing: boolean;
}>;
export function withFounderBios(cards: readonly DirectoryFounderCard[], bios: Record<string, string | null>): Array<DirectoryFounderCard & { founder_bio: string | null }>;
