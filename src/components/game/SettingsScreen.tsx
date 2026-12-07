import React from 'react';
import { useGame } from '@/context/GameContext';
import { useSettings } from '@/context/SettingsContext';
import { ArrowRight, Volume2, VolumeX, Moon, Sun, Vibrate } from 'lucide-react';

const SettingsScreen: React.FC = () => {
  const { setScreen } = useGame();
  const { 
    soundEnabled, 
    vibrationEnabled, 
    darkMode, 
    setSoundEnabled, 
    setVibrationEnabled, 
    setDarkMode,
    playSound,
    vibrate 
  } = useSettings();

  const handleSoundToggle = () => {
    setSoundEnabled(!soundEnabled);
    if (!soundEnabled) {
      // Play a test sound when enabling
      setTimeout(() => playSound('click'), 100);
    }
  };

  const handleVibrationToggle = () => {
    setVibrationEnabled(!vibrationEnabled);
    if (!vibrationEnabled) {
      // Test vibration when enabling
      setTimeout(() => vibrate(100), 100);
    }
  };

  const handleDarkModeToggle = () => {
    setDarkMode(!darkMode);
    playSound('click');
    vibrate(50);
  };

  return (
    <div className="min-h-screen flex flex-col px-5 relative">
      {/* Background effects */}
      <div className="absolute inset-0 bg-gradient-to-br from-background via-card/50 to-background" />
      <div className="absolute top-20 left-10 w-32 h-32 bg-primary/10 rounded-full blur-3xl" />
      <div className="absolute bottom-40 right-10 w-40 h-40 bg-imposter/10 rounded-full blur-3xl" />
      
      {/* Header - Sticky */}
      <div className="screen-header -mx-5 px-5 mb-4">
        <div className="flex items-center gap-3">
          <button 
            onClick={() => {
              playSound('click');
              vibrate(30);
              setScreen('hub');
            }}
            className="icon-btn"
          >
            <ArrowRight size={20} />
          </button>
          <h1 className="screen-title">الإعدادات</h1>
        </div>
      </div>
      
      {/* Settings: one grouped list, like iOS Settings */}
      <div className="relative z-10 flex-1 space-y-6 pt-2">
        <div className="rounded-2xl bg-card/60 border border-border/40 divide-y divide-border/40 overflow-hidden">
          {[
            { on: soundEnabled, toggle: handleSoundToggle, icon: soundEnabled ? Volume2 : VolumeX, title: "المؤثرات الصوتية", hint: "تفعيل أصوات اللعبة" },
            { on: vibrationEnabled, toggle: handleVibrationToggle, icon: Vibrate, title: "الاهتزاز", hint: "اهتزاز عند الأحداث المهمة" },
            { on: darkMode, toggle: handleDarkModeToggle, icon: darkMode ? Moon : Sun, title: "الوضع الداكن", hint: "تغيير مظهر التطبيق" },
          ].map(({ on, toggle, icon: Icon, title, hint }) => (
            <button key={title} onClick={toggle} role="switch" aria-checked={on} className="w-full flex items-center gap-3 px-4 py-3.5 text-right active:bg-secondary/60 transition-colors">
              <span className="w-8 h-8 rounded-lg bg-primary/15 text-primary flex items-center justify-center shrink-0">
                <Icon size={18} />
              </span>
              <span className="flex-1 min-w-0">
                <span className="block font-bold text-foreground">{title}</span>
                <span className="block text-xs text-muted-foreground mt-0.5">{hint}</span>
              </span>
              {/* Switch */}
              <span className={`w-12 h-7 rounded-full relative shrink-0 transition-colors duration-200 ${on ? 'bg-primary' : 'bg-secondary'}`}>
                <span className={`absolute top-0.5 w-6 h-6 rounded-full bg-white shadow transition-all duration-200 ease-out ${on ? 'left-0.5' : 'left-[calc(100%-1.625rem)]'}`} />
              </span>
            </button>
          ))}
        </div>

        <p className="text-center text-xs text-muted-foreground">
          <span className="font-black text-gradient">فعاليات</span> · الإصدار 1.0.0
        </p>
      </div>
    </div>
  );
};

export default SettingsScreen;
