import React, { useEffect, useRef, useState } from 'react';
import { VenetianMask, MessageCircleQuestion, Globe, Skull, type LucideIcon } from 'lucide-react';
import { useGame } from '@/context/GameContext';
import { useSettings } from '@/context/SettingsContext';

// The four games as a hand of cards that deals itself out, in the same colours as the hub cards.
// Icons, not emoji: iOS draws a square behind an emoji that has a filter or is scaled up.
const CARDS: { Icon: LucideIcon; tint: string; glow: string; x: number; r: number }[] = [
  { Icon: VenetianMask, tint: 'from-red-500/30 to-orange-500/20 border-red-500/40 text-red-400', glow: 'shadow-red-500/40', x: -78, r: -16 },
  { Icon: MessageCircleQuestion, tint: 'from-blue-500/30 to-cyan-500/20 border-blue-500/40 text-blue-400', glow: 'shadow-blue-500/40', x: -26, r: -5 },
  { Icon: Globe, tint: 'from-green-500/30 to-emerald-500/20 border-green-500/40 text-green-400', glow: 'shadow-green-500/40', x: 26, r: 5 },
  { Icon: Skull, tint: 'from-zinc-500/30 to-red-700/25 border-red-700/40 text-red-300', glow: 'shadow-red-700/40', x: 78, r: 16 },
];

// Floating outline shapes behind everything: [shape, colour, left %, top %, size px, drift seconds]
const SHAPES: [string, string, number, number, number, number][] = [
  ['circle', 'border-red-500/30', 12, 18, 46, 7],
  ['square', 'border-blue-500/30', 80, 14, 34, 9],
  ['ring', 'border-primary/30', 86, 52, 58, 8],
  ['square', 'border-green-500/30', 8, 62, 40, 10],
  ['circle', 'border-orange-400/30', 70, 80, 26, 6],
  ['plus', 'bg-primary/30', 22, 84, 18, 8],
  ['plus', 'bg-blue-400/30', 58, 26, 14, 7],
];

const SPLASH_MS = 3000;

const CSS = `
@keyframes sp-deal { from { opacity: 0; transform: translate(0, 60px) rotate(0deg) scale(.6); } to { opacity: 1; transform: translate(var(--x), var(--y)) rotate(var(--r)); } }
@keyframes sp-drift { 0%,100% { transform: translate(0,0) rotate(0deg); } 50% { transform: translate(14px,-22px) rotate(45deg); } }
@keyframes sp-pop { from { opacity: 0; transform: scale(.3); } to { opacity: 1; transform: none; } }
@keyframes sp-in { from { opacity: 0; transform: translateY(14px); filter: blur(8px); } to { opacity: 1; transform: none; filter: none; } }
@keyframes sp-shine { from { background-position: 200% 0; } to { background-position: -200% 0; } }
@keyframes sp-bar { from { transform: scaleX(0); } to { transform: scaleX(1); } }
.sp-card { animation: sp-deal .75s cubic-bezier(.34,1.56,.64,1) both; }
.sp-shape { animation: sp-pop .6s cubic-bezier(.34,1.56,.64,1) both, sp-drift var(--d) ease-in-out infinite; }
.sp-in { animation: sp-in .7s cubic-bezier(.22,1,.36,1) both; }
.sp-shine {
  background: linear-gradient(110deg, hsl(var(--primary)) 35%, #fde68a 50%, hsl(var(--primary)) 65%);
  background-size: 200% 100%; -webkit-background-clip: text; background-clip: text; color: transparent;
  animation: sp-in .7s cubic-bezier(.22,1,.36,1) both, sp-shine 2.2s linear infinite;
}
@media (prefers-reduced-motion: reduce) { .sp-card, .sp-shape, .sp-in { animation-duration: 1ms; animation-iteration-count: 1; } }
`;

const SplashScreen: React.FC = () => {
  const { setScreen } = useGame();
  const { playSound, unlockAudio, vibrate } = useSettings();
  const hasPlayedSound = useRef(false);
  const [lifted, setLifted] = useState(-1);

  // After the deal, the cards take turns popping up
  useEffect(() => {
    let i = 0;
    let interval: ReturnType<typeof setInterval>;
    const start = setTimeout(() => {
      setLifted(0);
      interval = setInterval(() => setLifted(++i % CARDS.length), 450);
    }, 900);
    return () => { clearTimeout(start); clearInterval(interval); };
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
      className="min-h-screen flex flex-col items-center justify-center px-5 relative cursor-pointer overflow-hidden bg-background"
      onClick={handleTap}
      onTouchStart={handleTap}
    >
      <style>{CSS}</style>
      <div className="absolute top-[38%] left-1/2 -translate-x-1/2 -translate-y-1/2 w-80 h-80 bg-primary/15 rounded-full blur-3xl pointer-events-none" />

      {/* Background shapes */}
      {SHAPES.map(([shape, colour, left, top, size, d], i) => (
        <div
          key={i}
          className="sp-shape absolute pointer-events-none"
          style={{ left: `${left}%`, top: `${top}%`, width: size, height: size, '--d': `${d}s`, animationDelay: `${i * 70}ms, 0s` } as React.CSSProperties}
        >
          {shape === 'plus' ? (
            <div className="relative w-full h-full">
              <div className={`absolute inset-x-0 top-1/2 -translate-y-1/2 h-[3px] rounded-full ${colour}`} />
              <div className={`absolute inset-y-0 left-1/2 -translate-x-1/2 w-[3px] rounded-full ${colour}`} />
            </div>
          ) : (
            <div
              className={`w-full h-full ${colour} ${shape === 'square' ? 'border-2 rounded-lg rotate-12' : 'rounded-full'} ${shape === 'ring' ? 'border-[6px]' : shape === 'circle' ? 'border-2' : ''}`}
            />
          )}
        </div>
      ))}

      <div className="relative z-10 flex flex-col items-center">
        {/* The hand of cards */}
        <div className="relative w-64 h-36 mb-8" dir="ltr">
          {CARDS.map(({ Icon, tint, glow, x, r }, i) => (
            <div
              key={i}
              className="sp-card absolute top-4 left-1/2 -ml-8"
              style={{ '--x': `${x}px`, '--y': `${Math.abs(r) * 0.9}px`, '--r': `${r}deg`, animationDelay: `${100 + i * 110}ms`, zIndex: lifted === i ? 10 : i } as React.CSSProperties}
            >
              <div
                className={`w-16 h-[5.5rem] rounded-2xl border bg-gradient-to-br ${tint} bg-card flex items-center justify-center transition-all duration-300 ease-out ${
                  lifted === i ? `-translate-y-4 scale-110 shadow-2xl ${glow}` : 'shadow-xl shadow-black/40'
                }`}
              >
                <Icon size={28} strokeWidth={2} />
              </div>
            </div>
          ))}
        </div>

        <h1 className="sp-shine text-6xl font-black tracking-tight leading-tight" style={{ animationDelay: '450ms, 1.1s' }}>
          فعاليات
        </h1>
        <p className="sp-in text-sm text-muted-foreground font-medium mt-2" style={{ animationDelay: '650ms' }}>
          جمّع شلتك وغيّروا جو
        </p>
      </div>

      <div
        className="sp-in absolute left-0 right-0 bottom-[max(1.5rem,var(--safe-b))] flex flex-col items-center gap-3"
        style={{ animationDelay: '800ms' }}
      >
        <div className="w-28 h-1 rounded-full bg-secondary overflow-hidden" dir="ltr">
          <div className="h-full bg-primary rounded-full origin-left" style={{ animation: `sp-bar ${SPLASH_MS}ms linear both` }} />
        </div>
        <p className="text-[11px] text-muted-foreground/70">
          اضغط للمتابعة · by <span className="text-primary/80 font-semibold">Hamza Tarkhan</span>
        </p>
      </div>
    </div>
  );
};

export default SplashScreen;
