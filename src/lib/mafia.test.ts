import { describe, it, expect } from 'vitest';
import {
  suggestRoles, fitRoles, resolveNight, winner, ROLE_INFO, MafiaPlayer, MafiaRole, MafiaState, mafiaReducer, MafiaAction, mafiaDecision, voteResult, buildRoles, newGame, nightSteps, NO_SHOT, addResult, rankOrder, shuffle,
} from './mafia';

const mafiaCount = (roles: MafiaRole[]) => roles.filter((r) => ROLE_INFO[r].team === 'mafia').length;
const mk = (roles: [MafiaRole, boolean][]): MafiaPlayer[] => roles.map(([role, alive], i) => ({ id: `p${i}`, name: `p${i}`, avatar: '', role, alive }));
const game = (roles: MafiaRole[]): MafiaState => ({
  players: mk(roles.map((r) => [r, true])), phase: { t: 'reveal' }, night: 1,
  picks: { kill: null, silence: null, check: null, protect: null, snipe: null }, silenced: null, lastKilled: null, saved: false, sniperUsed: false, queue: [], log: [],
});
const run = (s: MafiaState, ...acts: MafiaAction[]) => acts.reduce(mafiaReducer, s);

describe('mafia', () => {
  it('gives every player every role equally across all shuffle choices', () => {
    const roles: MafiaRole[] = ['godfather', 'sheikh', 'girl', 'boy', 'citizen'];
    const people = roles.map((_, i) => ({ id: `p${i}`, name: `p${i}`, avatar: '' }));
    const outcomes = new Set<string>();
    const counts = people.map(() => new Map<MafiaRole, number>());
    // Enumerate every equally likely Fisher–Yates choice: 5 × 4 × 3 × 2.
    for (let a = 0; a < 5; a++) for (let b = 0; b < 4; b++)
      for (let c = 0; c < 3; c++) for (let d = 0; d < 2; d++) {
        const draws = [(a + 0.5) / 5, (b + 0.5) / 4, (c + 0.5) / 3, (d + 0.5) / 2];
        const g = newGame(people, roles, () => draws.shift()!);
        outcomes.add(g.players.map((p) => p.role).join(','));
        g.players.forEach((p, i) => counts[i].set(p.role, (counts[i].get(p.role) ?? 0) + 1));
        expect(g.players.map((p) => p.id)).toEqual(people.map((p) => p.id));
      }
    expect(outcomes.size).toBe(120);
    counts.forEach((count) => roles.forEach((role) => expect(count.get(role)).toBe(24)));
  });

  it('deals again from fresh random draws without changing the selected deck', () => {
    const roles = suggestRoles(5);
    const original = [...roles];
    const people = roles.map((_, i) => ({ name: `p${i}`, avatar: '' }));
    const draws = [...Array(4).fill(0), ...Array(4).fill(0.999)];
    let calls = 0;
    const rand = () => { calls++; return draws.shift()!; };
    const first = newGame(people, roles, rand);
    const second = newGame(people, roles, rand);
    expect(calls).toBe(8);
    expect(second.players.map((p) => p.role)).not.toEqual(first.players.map((p) => p.role));
    expect(roles).toEqual(original);
    expect(second.players.map((p) => p.role).sort()).toEqual([...roles].sort());
    expect(second.phase).toEqual({ t: 'reveal' });
    expect(second.players.every((p) => p.alive)).toBe(true);
  });

  it('allows a repeated deal instead of biasing the next round against previous roles', () => {
    const roles = suggestRoles(5);
    expect(shuffle(roles, () => 0.999)).toEqual(roles);
    const people = roles.map((_, i) => ({ name: `p${i}`, avatar: '' }));
    expect(newGame(people, roles, () => 0.999).players).toEqual(newGame(people, roles, () => 0.999).players);
  });

  it('scales roles to any player count', () => {
    for (let n = 5; n <= 20; n++) {
      const r = suggestRoles(n);
      expect(r).toHaveLength(n);
      expect(mafiaCount(r)).toBeLessThan(n / 2);
      expect(r).toContain('sheikh');
    }
    expect(mafiaCount(suggestRoles(12))).toBe(3); // matches the show
    expect(suggestRoles(12).filter((r) => r !== 'citizen' && r !== 'mafia').sort()).toEqual(['girl', 'sheikh']); // no special role appears by itself
  });

  it('keeps the chosen roles when players join or leave', () => {
    const mine = buildRoles(6, 1, ['sheikh', 'sniper']);
    const more = fitRoles(mine, 9);
    expect(more).toHaveLength(9);
    expect(mafiaCount(more)).toBe(1);
    expect(more.filter((r) => r !== 'citizen' && r !== 'mafia').sort()).toEqual(['sheikh', 'sniper']);
    expect(mafiaCount(fitRoles(buildRoles(9, 4, []), 5))).toBe(2); // clamped to what 5 players allow
    expect(fitRoles(null, 4)).toEqual([]);
  });

  it('girl protection cancels the kill', () => {
    expect(resolveNight(2, 2)).toBeNull();
    expect(resolveNight(2, 3)).toBe(2);
    expect(resolveNight(null, 1)).toBeNull();
  });

  it('decides the winner', () => {
    expect(winner(mk([['mafia', false], ['citizen', true], ['sheikh', true]]))).toBe('town');
    expect(winner(mk([['mafia', true], ['citizen', true], ['sheikh', false]]))).toBe('mafia');
    expect(winner(mk([['mafia', true], ['citizen', true], ['girl', true]]))).toBeNull();
  });

  it('every special role is optional', () => {
    expect(buildRoles(7, 2, [])).toEqual(['mafia', 'mafia', 'citizen', 'citizen', 'citizen', 'citizen', 'citizen']);
    expect(buildRoles(7, 2, ['silencer', 'girl'])).toEqual(['silencer', 'mafia', 'girl', 'citizen', 'citizen', 'citizen', 'citizen']);
    expect(buildRoles(5, 1, ['godfather', 'silencer'])).toEqual(['godfather', 'citizen', 'citizen', 'citizen', 'citizen']);
  });

  it('a game without a sheikh skips his night step', () => {
    let s = run(game(['mafia', 'girl', 'citizen', 'citizen', 'citizen']), { type: 'beginNight' }, { type: 'nextStep' }, { type: 'toVote' }, { type: 'voteOut', idx: null });
    s = run(s, { type: 'pick', key: 'kill', idx: 2 }, { type: 'nextStep' });
    expect(s.phase).toEqual({ t: 'night', step: 1 }); // straight to the girl
  });

  it('vote result needs a single top player', () => {
    expect(voteResult({ a: 1, b: 1, c: 2 })).toBe(1);
    expect(voteResult({ a: 1, b: 2 })).toBeNull();
    expect(voteResult({})).toBeNull();
  });

  it('forced nextStep moves on without a pick (no kill)', () => {
    let s = run(game(['mafia', 'citizen', 'citizen', 'citizen', 'citizen']), { type: 'beginNight' }, { type: 'nextStep' }, { type: 'toVote' }, { type: 'voteOut', idx: null });
    s = run(s, { type: 'nextStep', force: true });
    expect(s.phase).toEqual({ t: 'day' });
    expect(s.players.every((p) => p.alive)).toBe(true);
  });

  it('godfather breaks mafia ties', () => {
    const ps = mk([['godfather', true], ['mafia', true], ['citizen', true], ['citizen', true]]);
    expect(mafiaDecision(ps, { p0: 3, p1: 2 })).toBe(3);
    expect(mafiaDecision(ps, { p1: 2 })).toBe(2);
    expect(mafiaDecision(ps, {})).toBeNull();
  });

  it('plays a round: intro night, kill, boy revenge from a vote, then night', () => {
    // 0 mafia, 1 sheikh, 2 girl, 3 boy, 4 citizen, 5 citizen, 6 citizen
    let s = run(game(['mafia', 'sheikh', 'girl', 'boy', 'citizen', 'citizen', 'citizen']), { type: 'beginNight' }, { type: 'nextStep' });
    expect(s.phase).toEqual({ t: 'day' }); // intro night kills no one
    s = run(s, { type: 'toVote' }, { type: 'voteOut', idx: null });
    expect(s.phase).toEqual({ t: 'night', step: 0 });
    // night 2: kill 4, sheikh checks 0, girl protects 4 -> saved
    s = run(s, { type: 'nextStep' }); // blocked without a pick
    expect(s.phase).toEqual({ t: 'night', step: 0 });
    s = run(s, { type: 'pick', key: 'kill', idx: 4 }, { type: 'nextStep' }, { type: 'pick', key: 'check', idx: 0 }, { type: 'nextStep' }, { type: 'pick', key: 'protect', idx: 4 }, { type: 'nextStep' });
    expect(s.phase).toEqual({ t: 'day' });
    expect(s.saved).toBe(true);
    // town votes out the boy; boy takes the mafia -> town wins
    s = run(s, { type: 'toVote' }, { type: 'voteOut', idx: 3 }, { type: 'continue' });
    expect(s.phase).toEqual({ t: 'boy', then: 'vote' });
    s = run(s, { type: 'boyTake', idx: 0 }, { type: 'continue' });
    expect(s.phase).toEqual({ t: 'end', win: 'town' });
  });

  it('boy taken at night returns to day', () => {
    let s = run(game(['mafia', 'boy', 'citizen', 'citizen', 'citizen', 'citizen']), { type: 'beginNight' }, { type: 'nextStep' }, { type: 'toVote' }, { type: 'voteOut', idx: null });
    s = run(s, { type: 'pick', key: 'kill', idx: 1 }, { type: 'nextStep' });
    expect(s.phase).toMatchObject({ t: 'out', idx: 1, by: 'night' });
    s = run(s, { type: 'continue' }, { type: 'boyTake', idx: 2 }, { type: 'continue' });
    expect(s.phase).toEqual({ t: 'day' });
    expect(s.players.filter((p) => p.alive)).toHaveLength(4);
  });
});

describe('sniper', () => {
  const people = ['أ', 'ب', 'ج', 'د', 'ه', 'و'].map((name) => ({ name, avatar: '🙂' }));
  it('can keep the bullet, then shoots once; both deaths are announced', () => {
    let s = { ...newGame(people, ['mafia', 'sniper', 'citizen', 'citizen', 'citizen', 'citizen']), night: 2 };
    s = { ...s, players: s.players.map((p, i) => ({ ...p, role: (['mafia', 'sniper', 'citizen', 'citizen', 'citizen', 'citizen'] as const)[i] })) };
    s = mafiaReducer(s, { type: 'beginNight' });
    expect(nightSteps(s)).toEqual(['kill', 'snipe']);
    s = mafiaReducer(s, { type: 'pick', key: 'kill', idx: 2 });
    s = mafiaReducer(s, { type: 'nextStep' });
    s = mafiaReducer(s, { type: 'pick', key: 'snipe', idx: NO_SHOT });
    s = mafiaReducer(s, { type: 'nextStep' });
    expect(s.sniperUsed).toBe(false);
    expect(s.phase).toMatchObject({ t: 'out', idx: 2 });
    s = mafiaReducer(s, { type: 'continue' });
    s = mafiaReducer(s, { type: 'toVote' });
    s = mafiaReducer(s, { type: 'voteOut', idx: null });
    s = mafiaReducer(s, { type: 'pick', key: 'kill', idx: 3 });
    s = mafiaReducer(s, { type: 'nextStep' });
    s = mafiaReducer(s, { type: 'pick', key: 'snipe', idx: 0 });
    s = mafiaReducer(s, { type: 'nextStep' });
    expect(s.sniperUsed).toBe(true);
    expect(s.phase).toMatchObject({ t: 'out', idx: 3 });
    expect(s.players[0].alive).toBe(false); // both died at once
    s = mafiaReducer(s, { type: 'continue' });
    expect(s.phase).toMatchObject({ t: 'out', idx: 0 });
    s = mafiaReducer(s, { type: 'continue' });
    expect(s.phase).toMatchObject({ t: 'end', win: 'town' });
  });

  it('no snipe step after the bullet is used', () => {
    const s = { ...newGame(people, ['mafia', 'sniper', 'citizen', 'citizen', 'citizen', 'citizen']), night: 3, sniperUsed: true };
    expect(nightSteps(s)).not.toContain('snipe');
  });
});

describe('cards-only games and ranking', () => {
  it('finish ends the game with the chosen winner', () => {
    const s = newGame([1, 2, 3, 4, 5].map((i) => ({ name: `p${i}`, avatar: '' })), ['mafia', 'citizen', 'citizen', 'citizen', 'sheikh']);
    expect(mafiaReducer(s, { type: 'finish', win: 'town' }).phase).toEqual({ t: 'end', win: 'town' });
  });

  it('winning team gets a win, everyone gets a game', () => {
    const players = mk([['mafia', true], ['sheikh', true], ['citizen', false]]);
    let r = addResult({}, players, 'town');
    r = addResult(r, players, 'mafia');
    // mafia win = 2 points, town win = 1
    expect(r).toMatchObject({ p0: { wins: 1, games: 2, points: 2 }, p1: { wins: 1, games: 2, points: 1 }, p2: { wins: 1, games: 2, points: 1 } });
    // details: what each player got on which team
    expect(r.p0.by).toEqual({ mafia: { wins: 1, games: 2 }, town: { wins: 0, games: 0 } });
    expect(r.p1.by).toEqual({ mafia: { wins: 0, games: 0 }, town: { wins: 1, games: 2 } });
    r = addResult(r, players, 'town');
    expect(rankOrder(r)[0][0]).toBe('p0'); // all on 2 points in 3 games: order kept
    r = addResult(r, players, 'mafia');
    expect(rankOrder(r)[0]).toMatchObject(['p0', { wins: 2, games: 4, points: 4 }]); // two mafia wins beat two town wins
    expect(addResult({ old: { wins: 3, games: 4 } }, [{ ...players[0], name: 'old' }], 'mafia').old.points).toBe(5); // old saves: wins count as points
  });
});
