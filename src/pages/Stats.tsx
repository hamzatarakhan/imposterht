import React, { useMemo, useState } from 'react';
import { EventRow, summarize } from '@/lib/stats';

const GAMES: Record<string, string> = { imposter: 'الإمبوستر', guessing: 'التخمين', countries: 'الدول', mafia: 'المافيا' };
const ERRORS: Record<string, string> = { wrong_password: 'كلمة السر غلط', not_configured: 'كلمة السر لسا مش محطوطة بلوفابل (STATS_PASSWORD)' };
const when = (iso: string) => new Date(iso).toLocaleString('ar-JO', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Amman' });

/** The owner's private usage page (/stats). */
const Stats: React.FC = () => {
  const [password, setPassword] = useState('');
  const [rows, setRows] = useState<EventRow[] | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const s = useMemo(() => rows && summarize(rows), [rows]);

  const load = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setBusy(true); setError('');
    try {
      const res = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/app-stats`, {
        method: 'POST', body: JSON.stringify({ password }),
        headers: { 'Content-Type': 'application/json', apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY },
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) setRows(data.rows); else setError(ERRORS[data.error] ?? 'ما زبط التحميل، جرّب كمان مرة');
    } catch { setError('ما في اتصال، جرّب كمان مرة'); }
    setBusy(false);
  };

  if (!s) {
    return (
      <form onSubmit={load} dir="rtl" className="min-h-screen flex flex-col justify-center gap-4 px-5 max-w-sm mx-auto">
        <h1 className="text-2xl font-black text-center">الإحصائيات</h1>
        <input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="كلمة السر" aria-label="كلمة السر"
          className="w-full text-base font-bold py-3 px-4 rounded-xl bg-secondary border-2 border-transparent focus:border-primary focus:outline-none" />
        {error && <p role="alert" className="text-sm font-bold text-destructive text-center">{error}</p>}
        <button disabled={!password || busy} className="w-full btn-primary-game text-lg disabled:opacity-50">{busy ? 'لحظة…' : 'ادخل'}</button>
      </form>
    );
  }

  const top = s.games[0]?.[1] ?? 1;
  return (
    <main dir="rtl" className="min-h-screen px-5 py-8 space-y-4 max-w-xl mx-auto">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-black">الإحصائيات</h1>
        <button onClick={() => load()} disabled={busy} className="text-sm font-bold text-primary">{busy ? 'لحظة…' : 'حدّث'}</button>
      </div>
      {error && <p role="alert" className="text-sm font-bold text-destructive">{error}</p>}
      <section className="card-game">
        <h2 className="font-bold mb-3">كم جوال فتح لعبة</h2>
        <div className="grid grid-cols-3 text-center">
          {([['اليوم', s.today], ['آخر 7 أيام', s.week], ['آخر 30 يوم', s.month]] as const).map(([label, n]) => (
            <div key={label}><p className="text-3xl font-black text-primary">{n}</p><p className="text-xs text-muted-foreground">{label}</p></div>
          ))}
        </div>
      </section>
      <section className="card-game space-y-3">
        <h2 className="font-bold">أكثر الألعاب اختيارًا (30 يوم)</h2>
        {s.games.length === 0 && <p className="text-sm text-muted-foreground">لسا ما حدا اختار لعبة</p>}
        {s.games.map(([id, n]) => (
          <div key={id}>
            <div className="flex justify-between text-sm font-bold mb-1"><span>{GAMES[id] ?? id}</span><span>{n}</span></div>
            <div className="h-2 rounded-full bg-secondary"><div className="h-2 rounded-full bg-primary" style={{ width: `${(n / top) * 100}%` }} /></div>
          </div>
        ))}
      </section>
      <section className="card-game space-y-2">
        <h2 className="font-bold">جولات المافيا ({s.mafia.length})</h2>
        {s.mafia.slice(0, 50).map((r, i) => (
          <div key={i} className="text-sm border-b border-border/40 last:border-0 pb-2 last:pb-0">
            <div className="flex justify-between gap-2"><span className="font-bold">{r.group_name ?? 'بدون شلة'}</span><span>{r.players ?? '؟'} لاعبين</span></div>
            <p className="text-xs text-muted-foreground">{[when(r.created_at), r.user_name, r.detail].filter(Boolean).join(' · ')}</p>
          </div>
        ))}
      </section>
      <section className="card-game space-y-2">
        <h2 className="font-bold">مين فات ({s.people.length})</h2>
        {s.people.slice(0, 100).map((p, i) => (
          <div key={i} className="flex justify-between gap-2 text-sm"><span className="font-bold">{p.name || 'بدون اسم'}</span><span className="text-xs text-muted-foreground">{p.opens} مرات · آخرها {when(p.last)}</span></div>
        ))}
      </section>
    </main>
  );
};

export default Stats;
