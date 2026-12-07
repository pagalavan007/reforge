/**
 * Reads founder biographies for matching. Biography text is public directory data.
 * The select list is only `id` and `bio`. Profile rows are never read here.
 */
export async function loadFounderBios(supabase, founderIds) {
  const ids = [...new Set((Array.isArray(founderIds) ? founderIds : []).filter((id) => typeof id === "string" && id))];
  if (!ids.length) return { ok: true, bios: {}, missing: false };
  try {
    const { data, error } = await supabase.from("directory_founders").select("id, bio").in("id", ids);
    if (error) return { ok: false, bios: {}, missing: false };
    const bios = {};
    for (const row of Array.isArray(data) ? data : []) {
      if (!row || typeof row.id !== "string") continue;
      bios[row.id] = typeof row.bio === "string" && row.bio.trim() ? row.bio : null;
    }
    return { ok: true, bios, missing: false };
  } catch {
    return { ok: false, bios: {}, missing: false };
  }
}

/** Attaches biographies onto card copies. Cards without a loaded biography keep a null bio. */
export function withFounderBios(cards, bios) {
  const table = bios && typeof bios === "object" ? bios : {};
  return (Array.isArray(cards) ? cards : []).map((card) => ({
    ...card,
    founder_bio: Object.hasOwn(table, card.founder_id) ? table[card.founder_id] : (card.founder_bio ?? null),
  }));
}
