import React, { useEffect, useRef, useState } from 'react';
import { Gamepad2, VenetianMask, MessageCircleQuestion, Globe, Skull, type LucideIcon } from 'lucide-react';
import { useGame } from '@/context/GameContext';
import { useSettings } from '@/context/SettingsContext';

// Icons, not emoji: iOS draws a square behind an emoji that has a filter or is scaled up.
const GAME_ICONS: LucideIcon[] = [VenetianMask, MessageCircleQuestion, Globe, Skull];
const SPLASH_MS = 3000;

const SplashScreen: React.FC = () => {
  const { setScreen } = useGame();
  const { playSound, unlockAudio, vibrate } = useSettings();
  const hasPlayedSound = useRef(false);
  const [activeIcon, setActiveIcon] = useState(0);

  useEffect(() => {
    const interval = setInterval(() => setActiveIcon((prev) => (prev + 1) % GAME_ICONS.length), 700);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => setScreen('hub'), SPLASH_MS);
    return () => clearTimeout(timer);
  }, [setScreen]);

  const handleTap = () => {
    unlockAudio();
    if (!hasPlayedSound.current) {
      hasPlayedSound.current = true;
      playSound('intro');
      vibrate([50, 30, 50]);
    }
    setTimeout(() => setScreen('hub'), 300);
  };

  return (
    <div
      className="min-h-screen flex flex-col items-center justify-center px-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] relative cursor-pointer overflow-hidden bg-background"
      onClick={handleTap}
      onTouchStart={handleTap}
    >
      <div className="absolute top-1/3 left-1/2 -translate-x-1/2 -translate-y-1/2 w-80 h-80 bg-primary/10 rounded-full blur-3xl pointer-events-none" />

      <div className="relative z-10 flex flex-col items-center animate-reveal">
        {/* App mark */}
        <div className="w-20 h-20 rounded-[1.75rem] bg-gradient-to-br from-primary to-orange-400 flex items-center justify-center shadow-lg shadow-primary/30 mb-6">
          <Gamepad2 size={40} strokeWidth={2} className="text-primary-foreground" />
        </div>

        <h1 className="text-6xl font-black text-gradient tracking-tight leading-tight mb-2">فعاليات</h1>
        <p className="text-sm text-muted-foreground font-medium">جمّع شلتك وغيّروا جو</p>

        {/* The four games, lighting up in turn */}
        <div className="flex items-center gap-3 mt-10">
          {GAME_ICONS.map((Icon, i) => (
            <div
              key={i}
              className={`w-12 h-12 rounded-2xl border flex items-center justify-center transition-all duration-300 ${
                activeIcon === i
                  ? 'bg-primary/15 border-primary/50 text-primary scale-110'
                  : 'bg-secondary/40 border-border/40 text-muted-foreground/50'
              }`}
            >
              <Icon size={22} strokeWidth={2} />
            </div>
          ))}
        </div>
      </div>

      {/* Progress + hint */}
      <div className="absolute left-0 right-0 bottom-[max(1.5rem,env(safe-area-inset-bottom))] flex flex-col items-center gap-3">
        <div className="w-32 h-1 rounded-full bg-secondary overflow-hidden">
          <div className="h-full bg-primary rounded-full origin-right" style={{ animation: `splash-progress ${SPLASH_MS}ms linear forwards` }} />
        </div>
        <p className="text-[11px] text-muted-foreground/70">
          اضغط للمتابعة · by <span className="text-primary/80 font-semibold">Hamza Tarkhan</span>
        </p>
      </div>
      <style>{'@keyframes splash-progress { from { transform: scaleX(0) } to { transform: scaleX(1) } }'}</style>
    </div>
  );
};

export default SplashScreen;
