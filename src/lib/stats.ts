export interface EventRow {
  created_at: string; kind: string; device_id: string | null; user_name: string | null;
  game: string | null; group_name: string | null; players: number | null; detail: string | null;
}

const day = (d: Date) => d.toLocaleDateString('en-CA', { timeZone: 'Asia/Amman' });

/** People are counted by phone, so someone who played three times today is one person. */
export function summarize(rows: EventRow[], now = new Date()) {
  const phones = (rs: EventRow[]) => new Set(rs.map((r) => r.device_id).filter(Boolean)).size;
  const week = rows.filter((r) => now.getTime() - Date.parse(r.created_at) < 7 * 86400_000);
  const games: Record<string, number> = {};
  for (const r of rows) if (r.kind === 'open_game' && r.game) games[r.game] = (games[r.game] ?? 0) + 1;
  const people = new Map<string, { name: string; last: string; opens: number }>();
  for (const r of rows) { // newest first
    if (!r.device_id) continue;
    const p = people.get(r.device_id);
    if (!p) people.set(r.device_id, { name: r.user_name ?? '', last: r.created_at, opens: 1 });
    else { p.opens++; p.name ||= r.user_name ?? ''; }
  }
  return {
    today: phones(rows.filter((r) => day(new Date(r.created_at)) === day(now))),
    week: phones(week),
    month: phones(rows),
    games: Object.entries(games).sort((a, b) => b[1] - a[1]),
    mafia: rows.filter((r) => r.kind === 'mafia_game'),
    people: [...people.values()],
  };
}
