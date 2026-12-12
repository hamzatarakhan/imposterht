import React, { useEffect, useState } from 'react';
import { alertsOn, pushSupport, turnOffAlerts, turnOnAlerts } from '@/services/roomPushService';
import { useTap } from './ui';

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
