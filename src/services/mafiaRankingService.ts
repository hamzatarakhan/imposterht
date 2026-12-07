import { supabase } from '@/integrations/supabase/client';
import { MafiaPlayer, Ranking, ROLE_INFO, pointsOf, tally } from '@/lib/mafia';

/** Adds one finished game for a group. Fails quietly (the local ranking still counts it). */
export async function pushResult(group: string, players: MafiaPlayer[], win: 'mafia' | 'town') {
  const rows = players.map((p) => ({ group_name: group, player_name: p.name, won: ROLE_INFO[p.role].team === win, winner: win }));
  const { error } = await supabase.from('mafia_results').insert(rows);
  return !error;
}

/** One finished game, for the history list. */
export interface GameRecord { at: string; win: 'mafia' | 'town' | null; winners: string[]; players: number }

/** The group's last games, newest first (rows of one game share their insert time). Null if unreachable. */
export async function fetchHistory(group: string, games = 10): Promise<GameRecord[] | null> {
  const { data, error } = await supabase.from('mafia_results').select('created_at, player_name, won, winner')
    .eq('group_name', group).order('created_at', { ascending: false }).limit(games * 20);
  if (error || !data) return null;
  const byGame = new Map<string, GameRecord>();
  for (const row of data) {
    const g = byGame.get(row.created_at) ?? { at: row.created_at, win: (row.winner as GameRecord['win']) ?? null, winners: [], players: 0 };
    g.players += 1;
    if (row.won) g.winners.push(row.player_name);
    byGame.set(row.created_at, g);
  }
  return [...byGame.values()].slice(0, games);
}

/** The group's ranking, or null if the database can't be reached. */
export async function fetchRanking(group: string): Promise<Ranking | null> {
  const { data, error } = await supabase.from('mafia_results').select('player_name, won, winner').eq('group_name', group).limit(10000);
  if (error || !data) return null;
  const r: Ranking = {};
  for (const row of data) {
    const cur = r[row.player_name];
    const win = row.winner === 'mafia' || row.winner === 'town' ? row.winner : null;
    if (win) {
      // The player's team: the winner if they won, the other side if they lost.
      r[row.player_name] = tally(cur, row.won ? win : win === 'mafia' ? 'town' : 'mafia', win);
    } else {
      // Rows from before the winner column: no team known, a win counts 1 point.
      const c = cur ?? { wins: 0, games: 0 };
      r[row.player_name] = { ...c, wins: c.wins + (row.won ? 1 : 0), games: c.games + 1, points: pointsOf(c) + (row.won ? 1 : 0) };
    }
  }
  return r;
}
