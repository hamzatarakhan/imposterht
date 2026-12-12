import { expect, it } from 'vitest';
import { nextTrail, type GameScreen } from './GameContext';

it('back goes to the screen this one was opened from, one at a time', () => {
  const open = (...s: GameScreen[]) => s.reduce(nextTrail, ['hub'] as GameScreen[]);
  expect(open('home', 'settings')).toEqual(['hub', 'home', 'settings']);
  expect(open('home', 'modeSelect', 'setup', 'playerNames')).toEqual(['hub', 'home', 'modeSelect', 'setup', 'playerNames']);
  expect(open('home', 'howToPlay', 'setup', 'home')).toEqual(['hub', 'home']); // no loops
  expect(open('home', 'setup', 'hub')).toEqual(['hub']);
});
