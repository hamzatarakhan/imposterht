import { expect, it } from 'vitest';
import { EventRow, summarize } from './stats';

const row = (r: Partial<EventRow>): EventRow => ({ created_at: '2026-12-12T09:00:00Z', kind: 'open_game', device_id: 'a', user_name: null, game: 'mafia', group_name: null, players: null, detail: null, ...r });

it('counts phones once, splits days in Amman time, and keeps the latest known name', () => {
  const s = summarize([
    row({}), row({ user_name: 'حمزة', game: 'countries' }),
    row({ device_id: 'b', created_at: '2026-12-11T21:30:00Z' }), // 00:30 on the 12th in Amman
    row({ device_id: 'c', created_at: '2026-12-11T20:30:00Z' }), // still the 11th
    row({ device_id: 'd', created_at: '2026-11-20T09:00:00Z', kind: 'mafia_game' }),
  ], new Date('2026-12-12T10:00:00Z'));
  expect([s.today, s.week, s.month]).toEqual([2, 3, 4]);
  expect(s.games).toEqual([['mafia', 3], ['countries', 1]]);
  expect(s.mafia).toHaveLength(1);
  expect(s.people[0]).toMatchObject({ name: 'حمزة', opens: 2 });
});
