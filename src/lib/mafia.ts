export type MafiaRole = 'godfather' | 'silencer' | 'mafia' | 'sheikh' | 'girl' | 'boy' | 'sniper' | 'citizen';

export const ROLE_INFO: Record<MafiaRole, { name: string; icon: string; team: 'mafia' | 'town'; desc: string }> = {
  godfather: { name: 'شيخ المافيا', icon: '🎩', team: 'mafia', desc: 'إذا اختلفت المافيا، إنت اللي بتقرر مين ينقتل' },
  silencer: { name: 'قص المافيا', icon: '✂️', team: 'mafia', desc: 'كل ليلة بتختار حدا يسكت طول النهار' },
  mafia: { name: 'مافيا', icon: '🔪', team: 'mafia', desc: 'كل ليلة بتتفقوا على حدا تقتلوه، وبالنهار مثّل إنك مواطن' },
  sheikh: { name: 'الشيخ', icon: '🕵️', team: 'town', desc: 'كل ليلة بتسأل عن لاعب وبتعرف إذا مافيا أو مواطن' },
  girl: { name: 'البنت', icon: '💉', team: 'town', desc: 'كل ليلة بتحمي لاعب من القتل' },
  boy: { name: 'الولد', icon: '💣', team: 'town', desc: 'لما تطلع من اللعبة بتاخد حدا معك' },
  sniper: { name: 'القناص', icon: '🎯', team: 'town', desc: 'معك رصاصة وحدة باللعبة كلها: بأي ليلة بتقدر تقنص فيها حدا' },
  citizen: { name: 'مواطن صالح', icon: '👤', team: 'town', desc: 'اكشف المافيا بالنقاش والتصويت' },
};

export const MIN_PLAYERS = 5;

export const MAFIA_SPECIALS: MafiaRole[] = ['godfather', 'silencer'];
export const TOWN_SPECIALS: MafiaRole[] = ['sheikh', 'girl', 'boy', 'sniper'];

/** Default setup: the mafia count grows with the group, the special roles never do (just the sheikh and the girl). */
export function suggestRoles(n: number): MafiaRole[] {
  const mafiaCount = n <= 6 ? 1 : n <= 10 ? 2 : n <= 13 ? 3 : Math.floor(n / 4);
  return buildRoles(n, mafiaCount, ['sheikh', 'girl']);
}

/** The chosen setup for a new player count: its special roles and mafia count stay, only citizens come and go. */
export function fitRoles(roles: MafiaRole[] | null, n: number): MafiaRole[] {
  if (n < MIN_PLAYERS) return [];
  if (!roles) return suggestRoles(n);
  if (roles.length === n) return roles;
  const mafia = roles.filter((r) => ROLE_INFO[r].team === 'mafia').length;
  return buildRoles(n, Math.min(mafia, maxMafia(n)), roles.filter((r) => r !== 'citizen' && r !== 'mafia'));
}

/** Every special role is optional. Mafia specials take mafia seats (as many as fit); the rest are plain mafia / citizens. */
export function buildRoles(n: number, mafiaCount: number, specials: MafiaRole[]): MafiaRole[] {
  const mafia = MAFIA_SPECIALS.filter((r) => specials.includes(r)).slice(0, mafiaCount);
  while (mafia.length < mafiaCount) mafia.push('mafia');
  const roles = [...mafia, ...TOWN_SPECIALS.filter((r) => specials.includes(r))];
  while (roles.length < n) roles.push('citizen');
  return roles.slice(0, n);
}

export const maxMafia = (n: number) => Math.max(1, Math.floor((n - 1) / 2));

export function shuffle<T>(arr: T[], rand = Math.random): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export interface MafiaPlayer { id?: string; name: string; avatar: string; role: MafiaRole; alive: boolean }

export const isMafia = (p: MafiaPlayer) => ROLE_INFO[p.role].team === 'mafia';

/** Kill target dies unless the girl protected the same player. Returns index killed or null. */
export function resolveNight(kill: number | null, protect: number | null): number | null {
  return kill !== null && kill !== protect ? kill : null;
}

/** Everyone who dies tonight: the mafia's target and the sniper's (NO_SHOT = kept the bullet); the girl's protection saves either. */
export function nightDeaths(p: Pick<Picks, 'kill' | 'protect' | 'snipe'>): number[] {
  const dead = [resolveNight(p.kill, p.protect), p.snipe !== null && p.snipe >= 0 ? resolveNight(p.snipe, p.protect) : null];
  return [...new Set(dead.filter((d): d is number => d !== null))];
}

/** Vote result: the single most-voted player, or null on a tie / no votes. */
export function voteResult(votes: Record<string, number>): number | null {
  const counts: Record<number, number> = {};
  for (const t of Object.values(votes)) counts[t] = (counts[t] ?? 0) + 1;
  const sorted = Object.entries(counts).sort((a, b) => b[1] - a[1]);
  if (!sorted.length || (sorted[1] && sorted[1][1] === sorted[0][1])) return null;
  return Number(sorted[0][0]);
}

export function winner(players: MafiaPlayer[]): 'mafia' | 'town' | null {
  const alive = players.filter((p) => p.alive);
  const m = alive.filter(isMafia).length;
  if (m === 0) return 'town';
  if (m >= alive.length - m) return 'mafia';
  return null;
}

/** Mafia kill choice: the godfather's pick wins; otherwise the most-picked target. */
export function mafiaDecision(players: MafiaPlayer[], picks: Record<string, number>): number | null {
  const gf = players.find((p) => p.alive && p.role === 'godfather' && p.id && picks[p.id] !== undefined);
  if (gf?.id) return picks[gf.id];
  const counts: Record<number, number> = {};
  let best: number | null = null;
  for (const t of Object.values(picks)) {
    counts[t] = (counts[t] ?? 0) + 1;
    if (best === null || counts[t] > counts[best]) best = t;
  }
  return best;
}

// ---------- game state machine (shared by local and online) ----------

export type StepKey = 'intro' | 'kill' | 'silence' | 'check' | 'protect' | 'snipe';
export type OutBy = 'night' | 'vote' | 'boy';
/** Sniper pick meaning: keep the bullet tonight. */
export const NO_SHOT = -1;
export type Phase =
  | { t: 'reveal' }
  | { t: 'night'; step: number }
  | { t: 'day' }
  | { t: 'vote' }
  | { t: 'out'; idx: number; by: OutBy; then?: 'day' | 'vote' }
  | { t: 'boy'; then: 'day' | 'vote' }
  | { t: 'end'; win: 'mafia' | 'town' };

export interface Picks { kill: number | null; silence: number | null; check: number | null; protect: number | null; snipe: number | null }
export interface MafiaState {
  players: MafiaPlayer[];
  phase: Phase;
  night: number; // 1 = intro night
  picks: Picks;
  silenced: number | null;
  lastKilled: number | null;
  saved: boolean;
  sniperUsed: boolean;
  queue: number[]; // more night deaths waiting to be announced
  plain?: boolean; // no red/green on private cards
  noIcons?: boolean; // no role emoji on private cards
  ranked?: boolean; // result already added to the ranking
  log: string[];
}

export type MafiaAction =
  | { type: 'beginNight' }
  | { type: 'pick'; key: Exclude<StepKey, 'intro'>; idx: number }
  | { type: 'nextStep'; force?: boolean } // force: move on even if nobody picked (auto narrator timeout)
  | { type: 'continue' }
  | { type: 'toVote' }
  | { type: 'voteOut'; idx: number | null }
  | { type: 'boyTake'; idx: number }
  | { type: 'finish'; win: 'mafia' | 'town' }; // cards-only games: the group says who won

export const STEP_INFO: Record<StepKey, { icon: string; who: string; line: string; role?: MafiaRole | 'anyMafia' }> = {
  intro: { icon: '🌙', who: 'الكل', line: 'الكل ينام… المافيا تفتح وتتعرّف على بعض. الشيخ يفتح، البنت تفتح، الولد يفتح… الكل يسكّر.' },
  kill: { icon: '🔪', who: 'المافيا', line: 'المافيا تفتح… مين بدكم تقتلوا؟', role: 'anyMafia' },
  silence: { icon: '✂️', who: 'قص المافيا', line: 'قص المافيا يفتح… مين بدك تسكّت بكرا؟', role: 'silencer' },
  check: { icon: '🕵️', who: 'الشيخ', line: 'الشيخ يفتح… عن مين بدك تسأل؟', role: 'sheikh' },
  protect: { icon: '💉', who: 'البنت', line: 'البنت تفتح… مين بدّك تحمي؟', role: 'girl' },
  snipe: { icon: '🎯', who: 'القناص', line: 'القناص يفتح… بدك تقنص حدا الليلة؟', role: 'sniper' },
};

export function nightSteps(s: Pick<MafiaState, 'players' | 'night'> & { sniperUsed?: boolean }): StepKey[] {
  if (s.night === 1) return ['intro'];
  const alive = (r: MafiaRole) => s.players.some((p) => p.alive && p.role === r);
  return ['kill', ...(alive('silencer') ? ['silence' as const] : []), ...(alive('sheikh') ? ['check' as const] : []), ...(alive('girl') ? ['protect' as const] : []), ...(alive('sniper') && !s.sniperUsed ? ['snipe' as const] : [])];
}

const emptyPicks: Picks = { kill: null, silence: null, check: null, protect: null, snipe: null };

export function newGame(people: { id?: string; name: string; avatar: string }[], roles: MafiaRole[], rand = Math.random): MafiaState {
  const dealt = shuffle(roles, rand);
  return {
    players: people.map((p, i) => ({ ...p, role: dealt[i], alive: true })),
    phase: { t: 'reveal' }, night: 1, picks: emptyPicks, silenced: null, lastKilled: null, saved: false, sniperUsed: false, queue: [], log: [],
  };
}

const outLine = (p: MafiaPlayer, by: OutBy) =>
  `${by === 'vote' ? '🗳️ انطرد' : by === 'boy' ? '💣 أخذه الولد' : '💀 انقتل'}: ${p.name} (${ROLE_INFO[p.role].name})`;

/** Shows who went out; they must already be marked dead. */
const announce = (s: MafiaState, idx: number, by: OutBy, then?: 'day' | 'vote'): MafiaState =>
  ({ ...s, log: [...s.log, outLine(s.players[idx], by)], phase: { t: 'out', idx, by, then } });

const kill = (players: MafiaPlayer[], dead: number[]) => players.map((p, i) => (dead.includes(i) ? { ...p, alive: false } : p));

function eliminate(s: MafiaState, idx: number, by: OutBy, then?: 'day' | 'vote'): MafiaState {
  return announce({ ...s, players: kill(s.players, [idx]) }, idx, by, then);
}

const startNight = (s: MafiaState): MafiaState => ({ ...s, picks: emptyPicks, phase: { t: 'night', step: 0 } });

export function mafiaReducer(s: MafiaState, a: MafiaAction): MafiaState {
  const ph = s.phase;
  switch (a.type) {
    case 'beginNight':
      return ph.t === 'reveal' ? startNight(s) : s;
    case 'pick':
      return ph.t === 'night' ? { ...s, picks: { ...s.picks, [a.key]: a.idx } } : s;
    case 'nextStep': {
      if (ph.t !== 'night') return s;
      const steps = nightSteps(s);
      const key = steps[ph.step];
      if (key !== 'intro' && s.picks[key] === null && !a.force) return s;
      if (ph.step < steps.length - 1) return { ...s, phase: { t: 'night', step: ph.step + 1 } };
      if (s.night === 1) return { ...s, night: 2, silenced: null, lastKilled: null, saved: false, phase: { t: 'day' } };
      const [dead, ...more] = nightDeaths(s.picks);
      const shot = s.picks.snipe !== null && s.picks.snipe >= 0;
      const next = { ...s, night: s.night + 1, silenced: s.picks.silence, lastKilled: dead ?? null, saved: s.picks.kill !== null && s.picks.kill === s.picks.protect, sniperUsed: s.sniperUsed || shot, queue: more, players: kill(s.players, more) }; // all of tonight's dead count before any winner check
      return dead === undefined ? { ...next, phase: { t: 'day' } } : eliminate(next, dead, 'night');
    }
    case 'continue': {
      if (ph.t !== 'out') return s;
      if (s.players[ph.idx].role === 'boy' && ph.by !== 'boy') return { ...s, phase: { t: 'boy', then: ph.by === 'night' ? 'day' : 'vote' } };
      const [nextDead, ...rest] = s.queue ?? []; // announce every death of the night before the winner
      if (nextDead !== undefined) return announce({ ...s, queue: rest }, nextDead, 'night');
      const w = winner(s.players);
      if (w) return { ...s, phase: { t: 'end', win: w } };
      const origin = ph.by === 'boy' ? ph.then : ph.by === 'night' ? 'day' : 'vote';
      return origin === 'vote' ? startNight(s) : { ...s, phase: { t: 'day' } };
    }
    case 'toVote':
      return ph.t === 'day' ? { ...s, phase: { t: 'vote' } } : s;
    case 'voteOut':
      if (ph.t !== 'vote') return s;
      return a.idx === null ? startNight({ ...s, log: [...s.log, '🗳️ ما حدا طلع'] }) : eliminate(s, a.idx, 'vote');
    case 'finish':
      return ph.t === 'end' ? s : { ...s, phase: { t: 'end', win: a.win } };
    case 'boyTake':
      return ph.t === 'boy' && s.players[a.idx]?.alive ? eliminate(s, a.idx, 'boy', ph.then) : s;
  }
}

// ---------- ranking across games (kept on the room creator's phone) ----------

type Team = 'mafia' | 'town';
/** Per player. points and the per-team split are optional: rankings saved before them only have wins (1 point each). */
export interface RankEntry { wins: number; games: number; points?: number; by?: Record<Team, { wins: number; games: number }> }
export type Ranking = Record<string, RankEntry>;

/** The mafia are few and win less often, so their win is worth more. */
export const winPoints = (win: Team) => (win === 'mafia' ? 2 : 1);
export const pointsOf = (e: RankEntry) => e.points ?? e.wins;

/** One more game for a player who played on `team` in a game `win` won. */
export function tally(cur: RankEntry | undefined, team: Team, win: Team): RankEntry {
  const c = cur ?? { wins: 0, games: 0 };
  const won = team === win;
  const by = c.by ?? { mafia: { wins: 0, games: 0 }, town: { wins: 0, games: 0 } };
  return {
    wins: c.wins + (won ? 1 : 0),
    games: c.games + 1,
    points: pointsOf(c) + (won ? winPoints(win) : 0),
    by: { ...by, [team]: { wins: by[team].wins + (won ? 1 : 0), games: by[team].games + 1 } },
  };
}

/** Adds one finished game: every player gets a game, the winning team's players get a win and its points. */
export function addResult(r: Ranking, players: MafiaPlayer[], win: Team): Ranking {
  const next = { ...r };
  for (const p of players) next[p.name] = tally(next[p.name], ROLE_INFO[p.role].team, win);
  return next;
}

/** Most points first; fewer games breaks a tie. */
export const rankOrder = (r: Ranking) => Object.entries(r).sort((a, b) => pointsOf(b[1]) - pointsOf(a[1]) || a[1].games - b[1].games);
