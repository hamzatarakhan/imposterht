import { logEvent } from '@/services/eventsService';
import React, { useEffect, useState } from 'react';
import { Plus, X } from 'lucide-react';
import { AVATAR_OPTIONS } from '@/context/GameContext';
import { MafiaAction, MafiaRole, MafiaState, MIN_PLAYERS, mafiaReducer, newGame, fitRoles } from '@/lib/mafia';
import { CardsOnlyView, RankingView, HistoryView, RoleCard, RoleEditor, Shell, DEFAULT_LOOK, GroupPicker, groupMembers, loadGroup, recordResult, useRanking, useTap } from './ui';

/** One phone, held by the narrator; cards are revealed by passing the phone around. */
const MafiaLocal: React.FC<{ onQuit: () => void }> = ({ onQuit }) => {
  const tap = useTap();
  const [names, setNames] = useState(() => groupMembers(loadGroup()).map((p) => ({ name: p.name, avatar: p.avatar })));
  const [newName, setNewName] = useState('');
  const [roles, setRoles] = useState<MafiaRole[] | null>(null);
  const [game, setGame] = useState<MafiaState | null>(null);
  const [look, setLook] = useState(DEFAULT_LOOK);
  const [reveal, setReveal] = useState<{ i: number; shown: boolean } | null>(null);
  const [group, setGroup] = useState(loadGroup);
  const [ranking, setRanking] = useRanking(group.trim());
  useEffect(() => {
    if (!game || game.phase.t !== 'end' || game.ranked) return;
    setGame((g) => g && { ...g, ranked: true });
    void recordResult(game, group.trim()).then(setRanking);
  }, [game]); // eslint-disable-line react-hooks/exhaustive-deps
  const dispatch = (a: MafiaAction) => setGame((g) => g && mafiaReducer(g, a));

  const n = names.length;
  const roleList = fitRoles(roles, n);

  const start = () => {
    logEvent('mafia_game', { game: 'mafia', group_name: group, players: names.length, detail: 'جوال واحد' });
    tap(50);
    setGame({ ...newGame(names, roleList), ...look });
    setReveal({ i: 0, shown: false });
  };

  if (game) {
    if (reveal) {
      const p = game.players[reveal.i];
      const next = () => { tap(); setReveal(reveal.i + 1 < game.players.length ? { i: reveal.i + 1, shown: false } : null); };
      // back: hide the card, then the player before, then the names
      const back = () => { tap(); if (reveal.shown) setReveal({ i: reveal.i, shown: false }); else if (reveal.i) setReveal({ i: reveal.i - 1, shown: false }); else setGame(null); };
      return (
        <Shell title="توزيع الكروت" onBack={back}>
          <div className="text-center text-sm text-muted-foreground font-bold">{reveal.i + 1} / {game.players.length}</div>
          {!reveal.shown ? (
            <div className="card-game text-center">
              <div className="text-6xl mb-4">{p.avatar}</div>
              <p className="text-muted-foreground mb-6">أعطِ الجوال لـ <span className="text-primary font-bold">{p.name}</span></p>
              <button onClick={() => { tap(50); setReveal({ ...reveal, shown: true }); }} className="w-full btn-primary-game text-lg">👀 أنا {p.name}، وريني كرتي</button>
            </div>
          ) : (
            <>
              <RoleCard me={p} players={game.players} plain={game.plain} noIcons={game.noIcons} />
              <button onClick={next} className="w-full btn-secondary-game">🙈 خبّيت كرتي، التالي</button>
            </>
          )}
        </Shell>
      );
    }
    const restart = () => setGame(null);
    const back = () => { tap(); if (game.phase.t === 'end') restart(); else setReveal({ i: game.players.length - 1, shown: false }); };
    return <CardsOnlyView s={game} onFinish={(win) => dispatch({ type: 'finish', win })} onQuit={back} onRestart={restart} ranking={ranking} />;
  }

  const add = () => {
    const name = newName.trim();
    if (!name || names.some((x) => x.name === name)) return;
    tap(); setNames([...names, { name, avatar: AVATAR_OPTIONS[n % AVATAR_OPTIONS.length] }]); setNewName('');
  };

  return (
    <Shell title="المافيا (جوال واحد)" onBack={onQuit}
      footer={<button onClick={start} disabled={n < MIN_PLAYERS} className="w-full btn-primary-game text-xl disabled:opacity-50 disabled:cursor-not-allowed">
        {n < MIN_PLAYERS ? `بدنا ${MIN_PLAYERS} لاعبين على الأقل` : '🎴 وزّع الكروت'}
      </button>}>
      <div className="card-game">
        <h2 className="font-bold mb-1">👥 اللاعبين ({n})</h2>
        <p className="text-xs text-muted-foreground mb-3">الجوال بيوزّع الكروت بس، والراوي بيكمّل. الراوي ما بيلعب، ما تضيفه</p>
        <div className="flex gap-2 mb-3">
          <input value={newName} onChange={(e) => setNewName(e.target.value.slice(0, 20))} onKeyDown={(e) => e.key === 'Enter' && add()}
            placeholder="اسم اللاعب" className="flex-1 text-sm font-bold py-2.5 px-3 rounded-xl bg-secondary border-2 border-transparent focus:border-primary focus:outline-none" />
          <button onClick={add} disabled={!newName.trim()} className="px-4 rounded-xl bg-primary text-primary-foreground disabled:opacity-50" aria-label="إضافة"><Plus size={20} /></button>
        </div>
        <div className="flex flex-wrap gap-2">
          {names.map((p, i) => (
            <span key={p.name} className="flex items-center gap-1 pl-1 pr-3 py-1.5 rounded-full bg-secondary text-sm font-bold">
              {p.avatar} {p.name}
              <button onClick={() => { tap(); setNames(names.filter((_, j) => j !== i)); }} className="p-1 text-muted-foreground hover:text-destructive" aria-label={`حذف ${p.name}`}><X size={14} /></button>
            </span>
          ))}
        </div>
      </div>
      {n >= MIN_PLAYERS && <RoleEditor n={n} roles={roleList} setRoles={setRoles} look={look} setLook={setLook} />}
      <GroupPicker group={group} setGroup={setGroup} people={names} onMembers={(m) => setNames(m.map((p) => ({ name: p.name, avatar: p.avatar })))} />
      <RankingView ranking={ranking} group={group.trim()} />
      <HistoryView group={group.trim()} refresh={ranking} />
    </Shell>
  );
};

export default MafiaLocal;
