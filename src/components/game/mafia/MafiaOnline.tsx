import { logEvent } from '@/services/eventsService';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Share2, QrCode, Pencil, X, Check } from 'lucide-react';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { supabase } from '@/integrations/supabase/client';
import { AVATAR_OPTIONS } from '@/context/GameContext';
import { useSavedPlayers } from '@/hooks/useSavedPlayers';
import {
  MafiaAction, MafiaRole, MIN_PLAYERS, NO_SHOT, ROLE_INFO, STEP_INFO, isMafia, mafiaDecision, mafiaReducer, newGame, nightSteps, fitRoles, voteResult,
} from '@/lib/mafia';
import { adoptGroupKey, callGroup, groupKey } from '@/services/roomPushService';
import QRCodeModal from '../QRCodeModal';
import { NotifyMe } from './RoomAlerts';
import { DayInfo, EndView, NoShotButton, DEFAULT_LOOK, GroupPicker, RankingView, HistoryView, WinnerButtons, loadGroup, loadMe, recordResult, saveMe, useRanking, OutCard, PlayerGrid, RoleCard, RoleEditor, SheikhAnswer, Shell, NarratorScript, useTap } from './ui';
import { Lobbyist, NarratorMode, Snapshot, NARRATOR_NAME, narratorMode } from './room';

// ponytail: the room creator's phone holds the whole game and talks to players over a Supabase Realtime channel
// (no tables). Roles travel in the broadcast, so a player poking at devtools could peek; move dealing to an
// edge function if that ever matters. If the creator's phone refreshes mid-game, sessionStorage restores it.

interface HostSnap extends Snapshot {
  auto: Lobbyist | null; // the creator plays and the phone narrates
  bots: Lobbyist[]; // 🧪 test players run by the creator's phone
  called?: string; // the group already told that this room is open
}
interface Act { from: string; kind: 'seen' | 'pick' | 'vote' | 'boy' | 'finish'; idx?: number; win?: 'mafia' | 'town' }

const emptySnap: HostSnap = { lobby: [], game: null, seen: [], votes: {}, mafiaPicks: {}, auto: null, bots: [] };

/** The 🧪 test-bots button shows only for testers: open the site once with ?test=1 (and ?test=0 to hide it again). */
const TESTER = (() => {
  try {
    const q = new URLSearchParams(window.location.search).get('test');
    if (q === '1') localStorage.setItem('mafia_tester', '1');
    if (q === '0') localStorage.removeItem('mafia_tester');
    return localStorage.getItem('mafia_tester') === '1';
  } catch { return false; }
})();

const BOTS: Lobbyist[] = Array.from({ length: 5 }, (_, i) => ({ id: `bot-${i + 1}`, name: `بوت ${i + 1}`, avatar: '🤖' }));

/** What the 🧪 test bots would do right now: confirm cards, act on their night turn, vote, take someone if the boy. */
function botActs(sn: Snapshot): Act[] {
  const g = sn.game;
  if (!g) return [];
  const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];
  const acts: Act[] = [];
  g.players.forEach((p, i) => {
    if (!p.id?.startsWith('bot-')) return;
    const ph = g.phase;
    const others = g.players.map((q, j) => ({ q, j })).filter((x) => x.q.alive && x.j !== i);
    if (!others.length) return;
    if (ph.t === 'reveal' && !sn.seen.includes(p.id)) acts.push({ from: p.id, kind: 'seen' });
    if (ph.t === 'night' && p.alive) {
      const key = nightSteps(g)[ph.step];
      if (key === 'kill' && isMafia(p) && sn.mafiaPicks[p.id] === undefined) {
        const town = others.filter((x) => !isMafia(x.q));
        if (town.length) acts.push({ from: p.id, kind: 'pick', idx: pick(town).j });
      } else if (key !== 'intro' && key !== 'kill' && STEP_INFO[key].role === p.role && g.picks[key] === null) {
        acts.push({ from: p.id, kind: 'pick', idx: key === 'snipe' && Math.random() < 0.6 ? NO_SHOT : pick(others).j });
      }
    }
    if (ph.t === 'vote' && p.alive && sn.votes[p.id] === undefined) acts.push({ from: p.id, kind: 'vote', idx: pick(others).j });
    if (ph.t === 'boy' && p.role === 'boy') acts.push({ from: p.id, kind: 'boy', idx: pick(others).j });
  });
  return acts;
}

const NARRATOR_MODES: { id: NarratorMode; icon: string; title: string; desc: string }[] = [
  { id: 'plays', icon: '🎭', title: 'راوي لاعب', desc: 'بيحكي وبيلعب معنا: بياخد كرت وبيغمّض وبيفتّح معكم، وما بيشوف أدوار حدا' },
  { id: 'stands', icon: '🎙️', title: 'قائد اللعبة', desc: 'بيحكي وبيقود اللعبة بس، ما بيلعب، وبيشوف مين المافيا ومين المواطنين' },
];

/** This phone's player id: survives a refresh and closing the browser. */
export const tabId = () => {
  try {
    const id = localStorage.getItem('mafia_player_id') ?? sessionStorage.getItem('mafia_tab_id') ?? crypto.randomUUID();
    localStorage.setItem('mafia_player_id', id);
    return id;
  } catch { return crypto.randomUUID(); }
};

/** Who's in the room: everyone who joined stays (marked away when their phone drops) until the host removes them.
 * Someone back on a new id with the same name takes their old place, in the lobby and in a running game. */
function mergeLobby<S extends Snapshot>(sn: S, present: Lobbyist[]): S {
  const here = new Set(present.map((p) => p.id));
  const kicked = new Set(sn.kicked ?? []);
  let lobby = sn.lobby.map((l) => ({ ...l, away: !here.has(l.id) }));
  let { game, seen, narrator } = sn;
  for (const p of present) {
    if (kicked.has(p.id) || lobby.some((l) => l.id === p.id)) continue;
    const old = lobby.find((l) => l.away && l.name.trim() === p.name.trim());
    if (!old) { lobby = [...lobby, { ...p, away: false }]; continue; }
    lobby = lobby.map((l) => (l === old ? { ...l, id: p.id, away: false } : l));
    if (narrator === old.id) narrator = p.id;
    if (game) game = { ...game, players: game.players.map((q) => (q.id === old.id ? { ...q, id: p.id } : q)) };
    seen = seen.map((x) => (x === old.id ? p.id : x));
  }
  return { ...sn, lobby, game, seen, narrator };
}

export const newRoomCode = () => Array.from({ length: 5 }, () => 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 31)]).join('');

function useChannel(code: string, me: { id: string; name: string; avatar: string; host?: boolean }, handlers: {
  onState?: (s: Snapshot) => void; onAct?: (a: Act) => void; onPresence?: (lobby: Lobbyist[]) => void; onJoin?: () => void;
}) {
  const [connected, setConnected] = useState(false);
  const chRef = useRef<RealtimeChannel | null>(null);
  const h = useRef(handlers);
  h.current = handlers;

  useEffect(() => {
    const ch = supabase.channel(`mafia-${code}`, { config: { presence: { key: me.id }, broadcast: { self: false } } });
    ch.on('broadcast', { event: 'state' }, ({ payload }) => h.current.onState?.(payload as Snapshot))
      .on('broadcast', { event: 'act' }, ({ payload }) => h.current.onAct?.(payload as Act))
      .on('presence', { event: 'sync' }, () => {
        const st = ch.presenceState<{ name: string; avatar: string; host?: boolean }>();
        const lobby = Object.entries(st).flatMap(([id, metas]) => (metas[0] && !metas[0].host ? [{ id, name: metas[0].name, avatar: metas[0].avatar }] : []));
        h.current.onPresence?.(lobby);
      })
      .on('presence', { event: 'join' }, () => h.current.onJoin?.())
      .subscribe(async (status) => {
        setConnected(status === 'SUBSCRIBED');
        if (status === 'SUBSCRIBED') await ch.track({ name: me.name, avatar: me.avatar, host: !!me.host });
      });
    chRef.current = ch;
    return () => { supabase.removeChannel(ch); chRef.current = null; };
  }, [code, me.id, me.name, me.avatar, me.host]);

  const send = (event: 'state' | 'act', payload: unknown) => chRef.current?.send({ type: 'broadcast', event, payload });
  return { connected, send };
}

const Offline: React.FC<{ connected: boolean }> = ({ connected }) =>
  connected ? null : <div className="rounded-xl bg-amber-500/15 text-amber-600 text-xs font-bold text-center py-2">⏳ عم نتصل بالغرفة…</div>;

/** Applies a game action and clears per-phase scratch (votes, mafia picks) when a new phase starts. */
function withAction<S extends Snapshot>(sn: S, a: MafiaAction): S {
  if (!sn.game) return sn;
  const prev = sn.game.phase;
  const game = mafiaReducer(sn.game, a);
  const ph = game.phase;
  return {
    ...sn, game,
    votes: ph.t === 'vote' && prev.t !== 'vote' ? {} : sn.votes,
    mafiaPicks: ph.t === 'night' && prev.t !== 'night' ? {} : sn.mafiaPicks,
  };
}

/** Validates a player's action against their role and the current phase, then applies it. */
function applyAct<S extends Snapshot>(sn: S, a: Act): S {
  const g = sn.game;
  if (!g) return sn;
  if (a.kind === 'finish') return a.from === sn.narrator && a.win && g.phase.t !== 'end' ? withAction(sn, { type: 'finish', win: a.win }) : sn;
  const me = g.players.find((p) => p.id === a.from);
  if (!me) return sn;
  const ph = g.phase;
  if (a.kind === 'seen' && ph.t === 'reveal') return sn.seen.includes(a.from) ? sn : { ...sn, seen: [...sn.seen, a.from] };
  if (a.idx === undefined) return sn;
  if (a.kind === 'pick' && a.idx === NO_SHOT && ph.t === 'night' && me.alive && me.role === 'sniper' && nightSteps(g)[ph.step] === 'snipe') return withAction(sn, { type: 'pick', key: 'snipe', idx: NO_SHOT });
  if (!g.players[a.idx]?.alive) return sn;
  if (a.kind === 'vote' && ph.t === 'vote' && me.alive) return { ...sn, votes: { ...sn.votes, [a.from]: a.idx } };
  if (a.kind === 'boy' && ph.t === 'boy' && me.role === 'boy') return withAction(sn, { type: 'boyTake', idx: a.idx });
  if (a.kind === 'pick' && ph.t === 'night' && me.alive) {
    const key = nightSteps(g)[ph.step];
    if (key === 'kill' && isMafia(me) && !isMafia(g.players[a.idx])) {
      const mafiaPicks = { ...sn.mafiaPicks, [a.from]: a.idx };
      const kill = mafiaDecision(g.players, mafiaPicks);
      return kill === null ? { ...sn, mafiaPicks } : withAction({ ...sn, mafiaPicks }, { type: 'pick', key: 'kill', idx: kill });
    }
    if (key === 'snipe' && a.from === me.id && g.players[a.idx] === me) return sn;
    if (key !== 'intro' && key !== 'kill' && STEP_INFO[key].role === me.role) return withAction(sn, { type: 'pick', key, idx: a.idx });
  }
  return sn;
}

/** The room creator's phone. With a human narrator it shows the narrator screens; in auto mode the creator plays and the phone narrates. */
export const MafiaHost: React.FC<{ code: string; onQuit: () => void }> = ({ code, onQuit }) => {
  const tap = useTap();
  const { savedPlayers } = useSavedPlayers();
  const me = useMemo(() => ({ id: tabId(), name: 'الراوي', avatar: '🎙️', host: true }), []);
  const storeKey = `mafia_host_${code}`;
  const [snap, setSnap] = useState<HostSnap>(() => {
    try { return { ...emptySnap, ...JSON.parse(localStorage.getItem(storeKey) || '{}') }; } catch { return emptySnap; }
  });
  const [roles, setRoles] = useState<MafiaRole[] | null>(null);
  const [look, setLook] = useState(DEFAULT_LOOK);
  const [showQR, setShowQR] = useState(false);
  const [editing, setEditing] = useState<{ id: string; name: string } | null>(null);
  const [kickAsk, setKickAsk] = useState<string | null>(null);
  const [myName, setMyName] = useState(snap.auto?.name ?? loadMe()?.name ?? savedPlayers[0]?.name ?? '');
  const [myAvatar, setMyAvatar] = useState(snap.auto?.avatar ?? loadMe()?.avatar ?? savedPlayers[0]?.avatar ?? '👤');
  const snapRef = useRef(snap);
  snapRef.current = snap;

  const { connected, send } = useChannel(code, me, {
    onAct: (a) => setSnap((sn) => applyAct(sn, a)),
    onPresence: (present) => setSnap((sn) => mergeLobby(sn, present)),
    onJoin: () => send('state', snapRef.current),
  });

  useEffect(() => {
    send('state', snap);
    try { localStorage.setItem(storeKey, JSON.stringify(snap)); } catch { /* private mode */ }
  }, [snap, connected]); // eslint-disable-line react-hooks/exhaustive-deps

  const dispatch = (a: MafiaAction) => setSnap((sn) => withAction(sn, a));

  // a finished game goes into the ranking once; players get it with the room state
  const [group, setGroup] = useState(loadGroup);
  const [ranking, setRanking] = useRanking(group.trim());
  useEffect(() => {
    const g = snap.game;
    if (!g || g.phase.t !== 'end' || g.ranked) return;
    setSnap((sn) => ({ ...sn, game: sn.game && { ...sn.game, ranked: true } }));
    void recordResult(g, group.trim()).then((r) => { setRanking(r); setSnap((sn) => ({ ...sn, ranking: r })); });
  }, [snap.game]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const host = myName.trim() ? { id: me.id, name: myName.trim(), avatar: myAvatar } : undefined;
    setSnap((sn) => ({ ...sn, host, ranking, group: group.trim() || undefined, groupKey: group.trim() ? groupKey(group) : undefined }));
  }, [myName, myAvatar, ranking, group, me.id]);

  const mode = narratorMode(snap);

  // Opening the room tells the group by itself, once per room and group (a short wait, so a name being typed is finished).
  const [tries, setTries] = useState(0);
  const calling = group.trim();
  const hostName = myName.trim();
  const untold = !!calling && !!hostName && connected && !snap.game && snap.called !== calling && tries < 3;
  useEffect(() => {
    if (!untold) return;
    // the server takes one alert a minute per group, so a failed one is tried again after that
    const t = setTimeout(async () => {
      const sent = await callGroup(calling, code, hostName).catch(() => null);
      if (sent === null) setTries((x) => x + 1); else setSnap((sn) => ({ ...sn, called: calling }));
    }, tries ? 65_000 : 4_000);
    return () => clearTimeout(t);
  }, [untold, calling, hostName, code, tries]);

  // 🧪 bots act one at a time, a moment apart, like slow humans
  const hasBots = snap.bots.length > 0 && !!snap.game;
  useEffect(() => {
    if (!hasBots) return;
    const t = setInterval(() => setSnap((sn) => {
      const acts = botActs(sn);
      return acts.length ? applyAct(sn, acts[Math.floor(Math.random() * acts.length)]) : sn;
    }), 1200);
    return () => clearInterval(t);
  }, [hasBots]);

  const quit = () => { try { localStorage.removeItem(storeKey); } catch { /* ignore */ } onQuit(); };
  const restart = () => setSnap((sn) => ({ ...sn, game: null, seen: [], votes: {}, mafiaPicks: {} }));
  const link = `${window.location.origin}/?mafia=${code}`;
  const share = async () => {
    tap();
    try { if (navigator.share) await navigator.share({ title: 'المافيا', text: `ادخل غرفة المافيا: ${code}`, url: link }); else await navigator.clipboard.writeText(link); } catch { /* cancelled */ }
  };

  const g = snap.game;

  // The app stops after the cards; the narrator runs the game out loud.
  if (g) {
    const ph = g.phase;
    const backToRoom = () => { tap(); if (ph.t === 'end' || window.confirm('بترجعوا كلكم على الغرفة وبتوقف اللعبة. بدك ترجع؟')) restart(); };
    const controls = ph.t === 'end'
      ? <button onClick={() => { tap(50); restart(); }} className="w-full btn-primary-game text-lg">🔄 العب مرة تانية</button>
      : <WinnerButtons onPick={(win) => dispatch({ type: 'finish', win })} />;
    return (
      <PlayerView snap={snap} myId={snap.auto?.id ?? me.id} connected={connected} onQuit={backToRoom}
        act={(kind, idx, win) => { tap(); setSnap((sn) => applyAct(sn, { from: snap.auto?.id ?? me.id, kind, idx, win })); }}
        footer={controls} />
    );
  }

  // Lobby
  const hostPlayer: Lobbyist | null = myName.trim() ? { id: me.id, name: myName.trim(), avatar: myAvatar } : null;
  const people = [...(hostPlayer ? [hostPlayer] : []), ...snap.lobby, ...snap.bots];
  const inLobby = (id: string) => snap.lobby.some((l) => l.id === id);
  const rename = () => {
    const name = editing?.name.trim();
    if (editing && name) setSnap((sn) => ({ ...sn, lobby: sn.lobby.map((l) => (l.id === editing.id ? { ...l, name: name.slice(0, 20) } : l)) }));
    setEditing(null);
  };
  const kick = (id: string) => {
    if (kickAsk !== id) { setKickAsk(id); return; }
    setKickAsk(null);
    setSnap((sn) => ({ ...sn, lobby: sn.lobby.filter((l) => l.id !== id), kicked: [...(sn.kicked ?? []), id], narrator: sn.narrator === id ? undefined : sn.narrator }));
  };
  const narrator = people.some((p) => p.id === snap.narrator) ? snap.narrator : undefined;
  const stands = mode === 'stands' ? narrator : undefined;
  const needNarrator = mode === 'stands' && !narrator;
  const players = people.filter((p) => p.id !== stands);
  const n = players.length;
  const roleList = fitRoles(roles, n);
  const canStart = n >= MIN_PLAYERS && !!hostPlayer && !needNarrator;
  const deal = () => {
    const bots = players.filter((p) => p.id.startsWith('bot-')).length;
    logEvent('mafia_game', { game: 'mafia', group_name: group, players: players.length - bots, detail: ['أونلاين', stands ? 'قائد اللعبة' : 'راوي لاعب', bots ? `${bots} تجريبي` : ''].filter(Boolean).join(' · ') });
    tap(50);
    if (hostPlayer) saveMe(hostPlayer.name, hostPlayer.avatar);
    setSnap((sn) => ({ ...sn, auto: hostPlayer, cardsOnly: true, mode, narrator, game: { ...newGame(players.map(({ id, name, avatar }) => ({ id, name, avatar })), roleList), ...look }, seen: [], votes: {}, mafiaPicks: {} }));
  };

  return (
    <Shell title="غرفة المافيا" onBack={quit}
      footer={<button onClick={deal} disabled={!canStart} className="w-full btn-primary-game text-xl disabled:opacity-50 disabled:cursor-not-allowed">
        {!hostPlayer ? 'اكتب اسمك أول' : needNarrator ? 'اختار مين قائد اللعبة 🎙️' : n < MIN_PLAYERS ? `بدنا ${MIN_PLAYERS} لاعبين على الأقل (${n})` : '🎴 وزّع الكروت'}
      </button>}>
      <Offline connected={connected} />
      <div className="card-game text-center">
        <p className="text-xs text-muted-foreground mb-1">كود الغرفة</p>
        <p className="text-4xl font-black tracking-[0.3em] text-primary mb-3" dir="ltr">{code}</p>
        <div className="flex gap-2">
          <button onClick={share} className="flex-1 py-2.5 rounded-xl bg-secondary font-bold text-sm flex items-center justify-center gap-2"><Share2 size={16} /> شارك الرابط</button>
          <button onClick={() => { tap(); setShowQR(true); }} className="flex-1 py-2.5 rounded-xl bg-secondary font-bold text-sm flex items-center justify-center gap-2"><QrCode size={16} /> QR</button>
        </div>
      </div>
      <QRCodeModal isOpen={showQR} onClose={() => setShowQR(false)} url={link} />

      <div className="card-game space-y-3">
        <h2 className="font-bold">{stands === me.id ? '🎙️ إنت قائد اللعبة' : '🙋 إنت كمان بتلعب'}</h2>
        <p className="text-[11px] text-muted-foreground">{stands === me.id ? 'ما بتاخد كرت، وبتشوف أدوار الكل على تلفونك من أول اللعبة' : 'الموبايل بيوزّع الكروت بس، وكل واحد بيشوف دوره وبسكّر'}</p>
        <div className="flex items-center gap-3">
              <button onClick={() => { tap(); setMyAvatar(AVATAR_OPTIONS[(AVATAR_OPTIONS.indexOf(myAvatar) + 1) % AVATAR_OPTIONS.length]); }}
                className="w-11 h-11 rounded-full bg-primary/20 flex items-center justify-center text-2xl shrink-0" aria-label="غيّر الأفاتار">{myAvatar}</button>
              <input value={myName} onChange={(e) => setMyName(e.target.value.slice(0, 20))} placeholder="اسمك"
                className="flex-1 text-sm font-bold py-2.5 px-3 rounded-xl bg-secondary border-2 border-transparent focus:border-primary focus:outline-none" />
            </div>
      </div>

      <div className="card-game space-y-2" role="radiogroup" aria-label="مين الراوي؟">
        <h2 className="font-bold mb-1">🎙️ مين الراوي؟</h2>
        {NARRATOR_MODES.map((m) => (
          <button key={m.id} role="radio" aria-checked={mode === m.id} onClick={() => { tap(); setSnap((sn) => ({ ...sn, mode: m.id })); }}
            className={`w-full flex items-center gap-3 p-3 rounded-2xl border-2 text-start ${mode === m.id ? 'border-primary bg-primary/15' : 'border-transparent bg-secondary/60'}`}>
            <span className="text-2xl">{m.icon}</span>
            <span><span className="block text-sm font-bold">{m.title}</span><span className="block text-xs text-muted-foreground">{m.desc}</span></span>
          </button>
        ))}
      </div>

      <div className="card-game">
        <h2 className="font-bold mb-1">👥 اللاعبين ({n})</h2>
        <p className="text-[11px] text-muted-foreground mb-3">{stands || mode === 'stands' ? 'اضغط 🎙️ جنب اسم قائد اللعبة' : 'اضغط 🎙️ جنب اسم الراوي، وبيطلعله على تلفونه شو يحكي بالترتيب (اختياري)'}</p>
        {n === 0 ? <p className="text-sm text-muted-foreground">⏳ بانتظار اللاعبين…</p> : (
          <div className="space-y-2">{people.map((p) => editing?.id === p.id ? (
            <div key={p.id} className="flex gap-2">
              <input value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} onKeyDown={(e) => e.key === 'Enter' && rename()} autoFocus maxLength={20}
                className="flex-1 text-sm font-bold py-2 px-3 rounded-xl bg-secondary border-2 border-primary focus:outline-none" />
              <button onClick={rename} className="px-3 rounded-xl bg-primary text-primary-foreground" aria-label="احفظ"><Check size={18} /></button>
            </div>
          ) : (
            <div key={p.id} className={`flex items-center gap-2 py-2 px-3 rounded-xl bg-secondary ${p.away ? 'opacity-60' : ''}`}>
              <span className="text-xl">{p.avatar}</span>
              <span className="flex-1 text-sm font-bold">{p.name}{p.id === me.id ? ' (إنت)' : ''}
                {p.id === narrator && <span className="block text-[11px] font-bold text-primary">{stands ? `${NARRATOR_NAME.stands}: ما بياخد كرت، وبيشوف أدوار الكل` : NARRATOR_NAME.plays}</span>}
                {'away' in p && p.away && <span className="block text-[11px] font-normal text-muted-foreground">طالع هلأ، بيضل بالغرفة وبياخد كرته لما يرجع</span>}</span>
              {!p.id.startsWith('bot-') && (
                <button onClick={() => { tap(); setSnap((sn) => ({ ...sn, narrator: sn.narrator === p.id ? undefined : p.id })); }} aria-label={`خلّي ${p.name} الراوي`}
                  className={p.id === narrator ? 'px-2 py-1 rounded-lg bg-primary text-primary-foreground text-xs font-bold' : 'p-1.5 text-base opacity-50 hover:opacity-100'}>🎙️</button>
              )}
              {inLobby(p.id) && <>
                <button onClick={() => { tap(); setEditing({ id: p.id, name: p.name }); }} className="p-1.5 text-muted-foreground hover:text-foreground" aria-label={`عدّل اسم ${p.name}`}><Pencil size={16} /></button>
                <button onClick={() => { tap(); kick(p.id); }} aria-label={`طلّع ${p.name}`}
                  className={kickAsk === p.id ? 'px-2 py-1 rounded-lg bg-destructive text-destructive-foreground text-xs font-bold' : 'p-1.5 text-muted-foreground hover:text-destructive'}>
                  {kickAsk === p.id ? 'طلّعه؟' : <X size={16} />}
                </button>
              </>}
            </div>
          ))}</div>
        )}
        {(TESTER || snap.bots.length > 0) && (
          <button onClick={() => { tap(); setSnap((sn) => ({ ...sn, bots: sn.bots.length ? [] : BOTS })); }}
            className="mt-3 w-full py-2.5 rounded-xl border-2 border-dashed border-border text-sm font-bold text-muted-foreground hover:text-foreground">
            {snap.bots.length ? '🧪 شيل اللاعبين التجريبيين' : '🧪 تيست: ضيف 5 لاعبين تجريبيين'}
          </button>
        )}
      </div>
      {n >= MIN_PLAYERS && <RoleEditor n={n} roles={roleList} setRoles={setRoles} look={look} setLook={setLook} />}
      <GroupPicker group={group} setGroup={setGroup} people={people.filter((p) => !p.id.startsWith('bot-'))} />
      <RankingView ranking={ranking} group={group.trim()} />
      <HistoryView group={group.trim()} refresh={ranking} />
      {group.trim() && <NotifyMe group={group.trim()} groupKey={groupKey(group)} />}
    </Shell>
  );
};

/** Who is in the room, read-only for the players: the creator 👑, the narrator 🎙️, and who stepped away. */
const RoomPeople: React.FC<{ snap: Snapshot; myId: string }> = ({ snap, myId }) => {
  const people: Lobbyist[] = [...(snap.host ? [snap.host] : []), ...snap.lobby, ...((snap as Partial<HostSnap>).bots ?? [])];
  return (
    <div className="card-game">
      <h2 className="font-bold mb-3">👥 بالغرفة ({people.length})</h2>
      <div className="space-y-2">{people.map((p) => (
        <div key={p.id} className={`flex items-center gap-2 py-2 px-3 rounded-xl bg-secondary ${p.away ? 'opacity-60' : ''}`}>
          <span className="text-xl">{p.avatar}</span>
          <span className="flex-1 text-sm font-bold">{p.name}{p.id === myId ? ' (إنت)' : ''}{p.id === snap.host?.id ? ' 👑' : ''}
            {p.away && <span className="block text-[11px] font-normal text-muted-foreground">طالع هلأ</span>}</span>
          {p.id === snap.narrator && <span className="text-xs font-bold text-primary">{NARRATOR_NAME[narratorMode(snap)]}</span>}
        </div>
      ))}</div>
    </div>
  );
};

/** The narrator's phone: everyone's role from the first moment, mafia first, and who has seen their card. */
const NarratorBoard: React.FC<{ snap: Snapshot }> = ({ snap }) => {
  const g = snap.game;
  if (!g) return null;
  if (g.phase.t === 'end') return <EndView s={g} ranking={snap.ranking} />;
  const order = [...g.players].sort((a, b) => Number(isMafia(b)) - Number(isMafia(a)));
  const counts = g.players.reduce<Record<string, number>>((c, p) => ({ ...c, [p.role]: (c[p.role] ?? 0) + 1 }), {});
  return (
    <>
      <div className="card-game text-center">
        <p className="font-bold">🤫 أدوار الكل، خلّي الشاشة إلك</p>
        <p className="text-xs text-muted-foreground mt-1">شاف كرته {snap.seen.filter((id) => g.players.some((p) => p.id === id)).length} من {g.players.length}</p>
      </div>
      <div className="card-game space-y-2">
        {order.map((p) => (
          <div key={p.id ?? p.name} className={`flex items-center gap-2 text-sm ${p.alive ? '' : 'opacity-60'}`}>
            <span className="text-lg">{p.avatar}</span><span className="font-bold flex-1">{p.name}</span>
            <span className={`font-bold ${isMafia(p) ? 'text-red-500' : 'text-emerald-500'}`}>{ROLE_INFO[p.role].icon} {ROLE_INFO[p.role].name}</span>
            <span className="w-5 text-center" aria-label={snap.seen.includes(p.id ?? '') ? 'شاف كرته' : 'لسا'}>{snap.seen.includes(p.id ?? '') ? '✅' : '⏳'}</span>
          </div>
        ))}
      </div>
      <p className="text-xs text-muted-foreground text-center leading-relaxed">
        {Object.entries(counts).map(([r, c]) => `${ROLE_INFO[r as MafiaRole].icon} ${ROLE_INFO[r as MafiaRole].name}${c > 1 ? ` ×${c}` : ''}`).join(' · ')}
      </p>
    </>
  );
};

/** What one player sees, driven entirely by the room snapshot. */
const PlayerView: React.FC<{
  snap: Snapshot | null; myId: string; connected: boolean; onQuit: () => void;
  act: (kind: Act['kind'], idx?: number, win?: Act['win']) => void; banner?: React.ReactNode; footer?: React.ReactNode; hello?: { name: string; avatar: string; code: string };
}> = ({ snap, myId, connected, onQuit, act, banner, footer, hello }) => {
  const [checked, setChecked] = useState<number | null>(null);
  const [peek, setPeek] = useState(false);
  const g = snap?.game;
  const myIdx = g ? g.players.findIndex((p) => p.id === myId) : -1;
  const mine = g?.players[myIdx];
  const phaseKey = g ? `${g.night}-${g.phase.t}-${g.phase.t === 'night' ? g.phase.step : ''}` : '';
  useEffect(() => { setChecked(null); setPeek(false); }, [phaseKey]);

  const wrap = (title: string, body: React.ReactNode, ownFooter?: React.ReactNode) => (
    <Shell title={title} onBack={peek ? () => setPeek(false) : onQuit} footer={ownFooter ?? footer}>
      <Offline connected={connected} />
      {banner}
      {mine && !mine.alive && g?.phase.t !== 'end' && <div className="rounded-xl bg-secondary text-center text-sm font-bold py-2">💀 طلعت من اللعبة، تابع بس ولا تحكي</div>}
      {body}
    </Shell>
  );

  if (!snap) return wrap('غرفة المافيا', <div className="card-game text-center"><div className="text-5xl mb-3">⏳</div><p className="font-bold">عم ندوّر على الغرفة {hello?.code}…</p><p className="text-sm text-muted-foreground mt-1">تأكد إنّو صاحب الغرفة فاتحها</p></div>);
  if (snap.kicked?.includes(myId) && !mine) return wrap('غرفة المافيا', (
    <div className="card-game text-center">
      <div className="text-5xl mb-3">👋</div>
      <p className="text-lg font-bold">صاحب الغرفة طلّعك منها</p>
      <button onClick={onQuit} className="mt-4 w-full btn-secondary-game">ارجع</button>
    </div>
  ));
  if (!g) return wrap('غرفة المافيا', (<>
    <div className="card-game text-center">
      <div className="text-5xl mb-3">{hello?.avatar}</div>
      <p className="text-lg font-bold">أهلا {hello?.name}! إنت بالغرفة ✅</p>
      <p className="text-sm text-muted-foreground mt-1">استنى صاحب الغرفة يوزّع الكروت</p>
      {snap.narrator === myId && <p className="text-sm font-bold text-primary mt-3">{narratorMode(snap) === 'plays' ? '🎭 إنت راوي لاعب: بتاخد كرت زيهم، وبيطلعلك هون شو تحكي' : '🎙️ إنت قائد اللعبة: ما رح تاخد كرت، ورح تشوف أدوار الكل هون'}</p>}
    </div>
    {snap.group && snap.groupKey && <NotifyMe group={snap.group} groupKey={snap.groupKey} />}
    <RoomPeople snap={snap} myId={myId} />
    <RankingView ranking={snap.ranking} group={snap.group} />
  </>));
  const narrates = snap.narrator === myId;
  const narratorFooter = footer ?? (narrates && g.phase.t !== 'end' ? <WinnerButtons onPick={(win) => act('finish', undefined, win)} /> : undefined);
  if (!mine && narrates) return wrap('🎙️ إنت قائد اللعبة', <><NarratorBoard snap={snap} />{g.phase.t !== 'end' && <NarratorScript s={g} />}</>, narratorFooter);
  if (!mine) return wrap('غرفة المافيا', <div className="card-game text-center"><p className="font-bold">اللعبة بلّشت بدونك 😅</p><p className="text-sm text-muted-foreground">استنى الجولة الجاية</p></div>);

  const ph = g.phase;
  if (ph.t === 'reveal') {
    const seen = snap.seen.includes(myId);
    if (snap.cardsOnly && seen && !peek) {
      return wrap(narrates ? '🎭 إنت الراوي' : '🤫 سكّر الموبايل', (<>
        {narrates && <NarratorScript s={g} />}
        <div className="card-game text-center">
          <div className="text-6xl mb-3">📵</div>
          <p className="text-lg font-bold">خلص، عرفت دورك</p>
          <p className="text-sm text-muted-foreground mt-1 mb-4">{narrates ? 'احكي بالترتيب اللي فوق، وغمّض وفتّح معهم' : 'سكّر الموبايل، والراوي بيكمّل اللعبة'}</p>
          <button onClick={() => setPeek(true)} className="text-sm text-muted-foreground underline">👀 شوف كرتي مرة تانية</button>
        </div>
      </>), narratorFooter);
    }
    if (snap.cardsOnly && seen) return wrap('كرتك', <RoleCard me={mine} players={g.players} plain={g.plain} noIcons={g.noIcons} />,
      <button onClick={() => setPeek(false)} className="w-full btn-primary-game text-lg">🙈 خبّي كرتي</button>);
    return wrap('كرتك', <RoleCard me={mine} players={g.players} plain={g.plain} noIcons={g.noIcons} />,
      <button onClick={() => act('seen')} disabled={seen} className="w-full btn-primary-game text-lg disabled:opacity-60">{seen ? '✅ تمام، استنى الباقي' : '🙈 شفت كرتي'}</button>);
  }

  if (ph.t === 'night') {
    const key = nightSteps(g)[ph.step];
    const mineTurn = mine.alive && key !== 'intro' && (key === 'kill' ? isMafia(mine) : STEP_INFO[key].role === mine.role);
    if (!mineTurn) return wrap('الليل 🌙', <div className="card-game text-center py-10"><div className="text-6xl mb-3">😴</div><p className="text-lg font-bold">نام وسكّر عيونك</p><p className="text-sm text-muted-foreground mt-1">الراوي بيصحّيك إذا إلك دور</p></div>);
    const info = STEP_INFO[key];
    const myPick = key === 'kill' ? snap.mafiaPicks[myId] ?? null : checked;
    return wrap('دورك 🌙', (
      <>
        <div className="card-game text-center"><div className="text-5xl mb-2">{info.icon}</div><p className="text-lg font-bold">{info.line}</p></div>
        {key === 'kill' && Object.keys(snap.mafiaPicks).length > 0 && (
          <div className="card-game text-sm space-y-1">
            {Object.entries(snap.mafiaPicks).map(([id, t]) => <p key={id}>{g.players.find((p) => p.id === id)?.name} ← {g.players[t]?.name}</p>)}
            {g.picks.kill !== null && <p className="font-bold text-red-500">القرار: {g.players[g.picks.kill].name}</p>}
          </div>
        )}
        <PlayerGrid players={g.players} selected={myPick} onPick={(i) => { setChecked(i); act('pick', i); }}
          filter={key === 'kill' ? (p) => p.alive && !isMafia(p) : (p, i) => p.alive && ((key !== 'check' && key !== 'snipe') || i !== myIdx)} />
        {key === 'snipe' && <NoShotButton picked={myPick} onPick={() => { setChecked(NO_SHOT); act('pick', NO_SHOT); }} />}
        {key === 'check' && checked !== null && checked >= 0 && <SheikhAnswer p={g.players[checked]} plain={g.plain} />}
      </>
    ));
  }

  if (ph.t === 'day') return wrap('النهار ☀️', <DayInfo s={g} />);
  if (ph.t === 'out') return wrap(ph.by === 'vote' ? 'نتيجة التصويت' : 'صباح الخير', <OutCard s={g} />);
  if (ph.t === 'end') return wrap('خلصت اللعبة', <EndView s={g} ranking={snap.ranking} />);

  if (ph.t === 'boy') {
    if (mine.role !== 'boy') return wrap('💣 الولد', <div className="card-game text-center"><p className="font-bold">{g.players.find((p) => p.role === 'boy')?.name} كان الولد!</p><p className="text-sm text-muted-foreground">عم يختار مين ياخد معه…</p></div>);
    return wrap('💣 خود حدا معك', (
      <>
        <div className="card-game text-center"><p className="font-bold">إنت الولد! مين بدك تاخد معك برا اللعبة؟</p></div>
        <PlayerGrid players={g.players} onPick={(i) => act('boy', i)} />
      </>
    ));
  }

  // vote
  const counts: Record<number, number> = {};
  Object.values(snap.votes).forEach((t) => { counts[t] = (counts[t] ?? 0) + 1; });
  return wrap('التصويت 🗳️', (
    <>
      <div className="card-game text-center">
        <p className="font-bold">{mine.alive ? 'مين بدك تطلّع؟' : 'عم يصوّتوا…'}</p>
        <p className="text-sm text-muted-foreground">اللي بياخد أكثر أصوات بيطلع، وإذا تعادلوا ما حدا بيطلع</p>
      </div>
      <PlayerGrid players={g.players} selected={snap.votes[myId] ?? null}
        onPick={mine.alive ? (i) => act('vote', i) : undefined} filter={(p, i) => p.alive && i !== myIdx}
        badge={(i) => counts[i] ? <span className="absolute top-1 left-1 min-w-[20px] h-5 px-1 rounded-full bg-primary text-primary-foreground text-[11px] font-black flex items-center justify-center">{counts[i]}</span> : null} />
    </>
  ));
};

/** A player's own phone. */
export const MafiaPlayerScreen: React.FC<{ code: string; name: string; avatar: string; onQuit: () => void }> = ({ code, name, avatar, onQuit }) => {
  const tap = useTap();
  const me = useMemo(() => ({ id: tabId(), name, avatar }), [name, avatar]);
  const [snap, setSnap] = useState<Snapshot | null>(null);
  const { connected, send } = useChannel(code, me, { onState: setSnap });
  useEffect(() => { if (snap?.group && snap.groupKey) adoptGroupKey(snap.group, snap.groupKey); }, [snap?.group, snap?.groupKey]);
  return (
    <PlayerView snap={snap} myId={me.id} connected={connected} onQuit={onQuit} hello={{ name, avatar, code }}
      act={(kind, idx, win) => { tap(); send('act', { from: me.id, kind, idx, win } satisfies Act); }} />
  );
};
