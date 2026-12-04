import React, { createContext, useContext, useState, useEffect, useRef, ReactNode } from 'react';
import { playSfx } from '@/lib/sfx';

interface SettingsState {
  soundEnabled: boolean;
  vibrationEnabled: boolean;
  darkMode: boolean;
}

interface SettingsContextType extends SettingsState {
  setSoundEnabled: (enabled: boolean) => void;
  setVibrationEnabled: (enabled: boolean) => void;
  setDarkMode: (enabled: boolean) => void;
  playSound: (type: 'click' | 'reveal' | 'win' | 'lose' | 'tick' | 'alarm' | 'intro' | 'welcome' | 'ready') => void;
  vibrate: (pattern?: number | number[]) => void;
  unlockAudio: () => void;
}

const STORAGE_KEY = 'imposter-settings';

const defaultSettings: SettingsState = {
  soundEnabled: true,
  vibrationEnabled: true,
  darkMode: true,
};

const SettingsContext = createContext<SettingsContextType | undefined>(undefined);


export const SettingsProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [settings, setSettings] = useState<SettingsState>(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) {
        return { ...defaultSettings, ...JSON.parse(stored) };
      }
    } catch (e) {
      console.error('Error loading settings:', e);
    }
    return defaultSettings;
  });

  // Singleton AudioContext for mobile compatibility
  const audioContextRef = useRef<AudioContext | null>(null);
  const isAudioUnlockedRef = useRef(false);

  // Get or create AudioContext
  const getAudioContext = (): AudioContext | null => {
    try {
      if (!audioContextRef.current) {
        audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)();
      }
      return audioContextRef.current;
    } catch (e) {
      console.error('Error creating AudioContext:', e);
      return null;
    }
  };

  // Unlock audio for mobile browsers (must be called from user gesture)
  const unlockAudio = () => {
    const ctx = getAudioContext();
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().then(() => {
        isAudioUnlockedRef.current = true;
        console.log('Audio unlocked successfully');
      }).catch(e => {
        console.error('Failed to unlock audio:', e);
      });
    } else if (ctx) {
      isAudioUnlockedRef.current = true;
    }
  };

  // Auto-unlock audio on first user interaction
  useEffect(() => {
    const handleUserInteraction = () => {
      unlockAudio();
      // Remove listeners after first interaction
      document.removeEventListener('touchstart', handleUserInteraction);
      document.removeEventListener('touchend', handleUserInteraction);
      document.removeEventListener('click', handleUserInteraction);
    };

    document.addEventListener('touchstart', handleUserInteraction, { passive: true });
    document.addEventListener('touchend', handleUserInteraction, { passive: true });
    document.addEventListener('click', handleUserInteraction, { passive: true });

    return () => {
      document.removeEventListener('touchstart', handleUserInteraction);
      document.removeEventListener('touchend', handleUserInteraction);
      document.removeEventListener('click', handleUserInteraction);
    };
  }, []);

  // Apply dark mode to document
  useEffect(() => {
    if (settings.darkMode) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [settings.darkMode]);

  // Persist settings to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
    } catch (e) {
      console.error('Error saving settings:', e);
    }
  }, [settings]);

  const setSoundEnabled = (enabled: boolean) => {
    setSettings(prev => ({ ...prev, soundEnabled: enabled }));
  };

  const setVibrationEnabled = (enabled: boolean) => {
    setSettings(prev => ({ ...prev, vibrationEnabled: enabled }));
  };

  const setDarkMode = (enabled: boolean) => {
    setSettings(prev => ({ ...prev, darkMode: enabled }));
  };

  // Play sound using Web Audio API
  const playSound = (type: 'click' | 'reveal' | 'win' | 'lose' | 'tick' | 'alarm' | 'intro' | 'welcome' | 'ready') => {
    if (!settings.soundEnabled) return;

    try {
      const audioContext = getAudioContext();
      if (!audioContext) return;

      // Resume context if suspended (mobile browsers)
      if (audioContext.state === 'suspended') {
        audioContext.resume();
      }

      playSfx(audioContext, type);
    } catch (e) {
      console.error('Error playing sound:', e);
    }
  };

  // Vibrate device
  const vibrate = (pattern: number | number[] = 50) => {
    if (!settings.vibrationEnabled) return;

    try {
      if ('vibrate' in navigator) {
        navigator.vibrate(pattern);
      }
    } catch (e) {
      console.error('Error vibrating:', e);
    }
  };

  return (
    <SettingsContext.Provider
      value={{
        ...settings,
        setSoundEnabled,
        setVibrationEnabled,
        setDarkMode,
        playSound,
        vibrate,
        unlockAudio,
      }}
    >
      {children}
    </SettingsContext.Provider>
  );
};

export const useSettings = () => {
  const context = useContext(SettingsContext);
  if (!context) {
    throw new Error('useSettings must be used within a SettingsProvider');
  }
  return context;
};
