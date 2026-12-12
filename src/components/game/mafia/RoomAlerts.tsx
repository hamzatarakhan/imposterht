import React, { useEffect, useState } from 'react';
import { alertsOn, callGroup, countAlerts, pushSupport, turnOffAlerts, turnOnAlerts } from '@/services/roomPushService';
import { useTap } from './ui';

const WAIT = 10; // seconds to change the group or cancel before it's sent

/** "نبّهني": this phone gets a notification when someone opens a room for the group. */
export const NotifyMe: React.FC<{ group: string; groupKey: string }> = ({ group, groupKey }) => {
  const tap = useTap();
  const [on, setOn] = useState(() => alertsOn(group));
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => { setOn(alertsOn(group)); setFailed(false); }, [group]);
  const support = pushSupport();
  if (support === 'none') return null;
  const toggle = async () => {
    tap();
    setBusy(true);
    const ok = on ? await turnOffAlerts(group) : await turnOnAlerts(group, groupKey);
    setFailed(!ok);
    setOn(alertsOn(group));
    setBusy(false);
  };
  return (
    <div className="card-game space-y-2">
      <div className="flex items-center gap-3">
        <span className="text-2xl">🔔</span>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-bold">نبّهني لما تنفتح غرفة {group}</p>
          <p className="text-xs text-muted-foreground">
            {support === 'install' ? 'على الآيفون: ضيف التطبيق للشاشة الرئيسية، افتحه من هناك، وادخل الغرفة بالكود'
              : support === 'blocked' ? 'الإشعارات ممنوعة لهالتطبيق، اسمح فيها من إعدادات الموبايل'
              : on ? 'مفعّل، بيجيك إشعار وبتدخل بكبسة' : 'بيجيك إشعار على موبايلك حتى لو التطبيق مسكّر'}
          </p>
        </div>
        {support === 'ok' && (
          <button onClick={toggle} disabled={busy} aria-pressed={on}
            className={`px-3 py-2 rounded-xl text-sm font-bold shrink-0 disabled:opacity-50 ${on ? 'bg-secondary text-muted-foreground' : 'bg-primary text-primary-foreground'}`}>
            {busy ? '⏳' : on ? 'وقّف' : 'نبّهني'}
          </button>
        )}
      </div>
      {failed && pushSupport() === 'ok' && <p role="alert" className="text-xs font-bold text-amber-600">ما زبطت، جرّب كمان مرة</p>}
    </div>
  );
};

/** The room creator's phone: tells the group the room is open, by itself after a short wait, once per room and group. */
export const CallGroup: React.FC<{ group: string; code: string; host: string; link: string; called?: string; onCalled: (group: string) => void }> = ({ group, code, host, link, called, onCalled }) => {
  const tap = useTap();
  const [count, setCount] = useState<number | null>(null);
  const [left, setLeft] = useState<number | null>(null); // countdown; null = not counting
  const [status, setStatus] = useState<'idle' | 'sending' | 'failed'>('idle');
  const [sent, setSent] = useState<number | null>(null);

  useEffect(() => {
    let live = true;
    setCount(null); setLeft(null); setSent(null); setStatus('idle');
    void countAlerts(group).then((c) => {
      if (!live) return;
      setCount(c);
      if (c && called !== group) setLeft(WAIT);
    });
    return () => { live = false; };
  }, [group]); // eslint-disable-line react-hooks/exhaustive-deps

  const send = async () => {
    setLeft(null);
    setStatus('sending');
    const n = await callGroup(group, code, host);
    setStatus(n === null ? 'failed' : 'idle');
    if (n !== null) { setSent(n); onCalled(group); }
  };
  useEffect(() => {
    if (left === null || !host) return;
    if (left <= 0) { void send(); return; }
    const t = setTimeout(() => setLeft(left - 1), 1000);
    return () => clearTimeout(t);
  }, [left, host]); // eslint-disable-line react-hooks/exhaustive-deps

  const text = encodeURIComponent(`🔪 فتحنا غرفة المافيا، يلا فوتوا!\n${link}`);
  return (
    <div className="card-game space-y-3">
      <div>
        <h2 className="font-bold">📣 نادي {group}</h2>
        <p className="text-xs text-muted-foreground mt-1" aria-live="polite">
          {status === 'sending' ? 'عم نبعت…'
            : status === 'failed' ? 'ما انبعت. استنى دقيقة وجرّب كمان مرة، أو ابعت واتساب'
            : sent !== null ? (sent ? `✅ وصل الإشعار لـ ${sent}` : 'ما وصل لحدا، ابعتلهم واتساب')
            : left !== null ? (host ? `رح نبعت إشعار لـ ${count} بعد ${left} ثواني` : 'اكتب اسمك عشان نبعت الإشعار')
            : count === null ? 'ابعت الرابط على الواتساب'
            : count === 0 ? 'لسا ما حدا فعّل 🔔 نبّهني. بيفعّلوها من جوا الغرفة، وهلأ ابعتلهم واتساب'
            : `${count} مفعّلين الإشعار`}
        </p>
      </div>
      <div className="flex gap-2">
        {!!count && <button disabled={status === 'sending' || !host} onClick={() => { tap(); void send(); }} className="flex-1 py-2.5 rounded-xl bg-primary text-primary-foreground font-bold text-sm disabled:opacity-50">🔔 {sent !== null || called === group ? 'نادي كمان مرة' : 'نادي هلأ'}</button>}
        {left !== null && <button onClick={() => { tap(); setLeft(null); }} className="px-4 py-2.5 rounded-xl bg-secondary font-bold text-sm">لا تبعت</button>}
        {left === null && <a href={`https://wa.me/?text=${text}`} target="_blank" rel="noopener noreferrer" onClick={() => tap()} className="flex-1 py-2.5 rounded-xl bg-secondary font-bold text-sm text-center">💬 واتساب</a>}
      </div>
    </div>
  );
};
