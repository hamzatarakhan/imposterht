import { supabase } from '@/integrations/supabase/client';

/** One id per phone, kept forever, so the same person shows up as the same device. */
const deviceId = () => {
  try {
    let id = localStorage.getItem('device_id');
    if (!id) { id = crypto.randomUUID(); localStorage.setItem('device_id', id); }
    return id;
  } catch { return null; }
};

/** The name this phone's owner typed once, in any game. */
export const savedName = (): string | null => {
  try {
    const n = localStorage.getItem('user_name') || JSON.parse(localStorage.getItem('mafia_me') || 'null')?.name;
    return n?.trim() || null;
  } catch { return null; }
};

/** Fire-and-forget usage log (app_events): which game was opened, Mafia group and player count. Must never break the tap that called it. */
export async function logEvent(kind: 'open_game' | 'mafia_game', e: { game?: string; group_name?: string | null; players?: number; detail?: string } = {}) {
  if (/^(localhost|127\.)/.test(location.hostname)) return; // ponytail: dev runs don't count
  try {
    // a query has no .catch() and is only sent once awaited
    await (supabase as unknown as { from: (t: string) => { insert: (r: object) => PromiseLike<unknown> } }).from('app_events')
      .insert({ kind, device_id: deviceId(), user_name: savedName(), game: e.game ?? null, group_name: e.group_name?.trim() || null, players: e.players ?? null, detail: e.detail ?? null });
  } catch { /* usage numbers only */ }
}
