import { afterEach, expect, it, vi } from 'vitest';

const then = vi.fn((ok: (v: unknown) => void) => ok({ error: null }));
const insert = vi.fn(() => ({ then })); // like a real query: thenable, but no .catch()
const client = { from: vi.fn(() => ({ insert })) };
vi.mock('@/integrations/supabase/client', () => ({ supabase: client }));
afterEach(() => vi.unstubAllGlobals());

it('logs on the real site without ever breaking the tap (games did not open once because of this)', async () => {
  vi.stubGlobal('location', { hostname: 'imposter.my' });
  const { logEvent } = await import('./eventsService');
  await expect(logEvent('open_game', { game: 'mafia' })).resolves.toBeUndefined();
  expect(then).toHaveBeenCalled(); // really sent
  insert.mockImplementationOnce(() => { throw new Error('down'); });
  await expect(logEvent('open_game')).resolves.toBeUndefined();
});
