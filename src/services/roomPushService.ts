import { supabase } from '@/integrations/supabase/client';

// Every group (شلة) has a random key besides its name. It travels inside the room, so only people who were in a
// room with the group can get its alerts or send one, and two groups with the same name never mix.
const KEYS = 'mafia_group_keys';
const ON = 'mafia_group_alerts'; // group name → the key this phone gets alerts for
const norm = (g: string) => g.trim().toLowerCase();
const read = (k: string): Record<string, string> => { try { return JSON.parse(localStorage.getItem(k) || '{}') ?? {}; } catch { return {}; } };
const write = (k: string, group: string, v?: string) => {
  const all = read(k);
  if (v) all[norm(group)] = v; else delete all[norm(group)];
  try { localStorage.setItem(k, JSON.stringify(all)); } catch { /* private mode */ }
};

/** The group's key on this phone, made on first use. */
export function groupKey(group: string) {
  const old = read(KEYS)[norm(group)];
  if (old) return old;
  const key = crypto.randomUUID();
  write(KEYS, group, key);
  return key;
}

type Reply = { key?: string; count?: number; sent?: number; ok?: boolean };
async function call(body: Record<string, unknown>): Promise<Reply | null> {
  const { data, error } = await supabase.functions.invoke('room-push', { body });
  return error ? null : (data as Reply);
}

export type PushSupport = 'ok' | 'install' | 'blocked' | 'none';
/** install: iPhones only allow notifications for the app opened from the home screen. */
export function pushSupport(): PushSupport {
  const iPhone = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const installed = window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
  if (iPhone && !installed) return 'install';
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return 'none';
  return Notification.permission === 'denied' ? 'blocked' : 'ok';
}

const current = async () => (await navigator.serviceWorker?.getRegistration())?.pushManager?.getSubscription() ?? null;

async function register(group: string, key: string) {
  const reg = await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (!sub) {
    const server = (await call({ action: 'key' }))?.key;
    if (!server) return false;
    sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: server });
  }
  const { endpoint, keys } = sub.toJSON();
  if (!(await call({ action: 'subscribe', group: key, endpoint, p256dh: keys?.p256dh, auth: keys?.auth }))?.ok) return false;
  write(ON, group, key);
  return true;
}

export const alertsOn = (group: string) => !!read(ON)[norm(group)] && 'Notification' in window && Notification.permission === 'granted';

/** Call straight from a tap: browsers only show the permission question then. */
export async function turnOnAlerts(group: string, key: string) {
  if ((await Notification.requestPermission()) !== 'granted') return false;
  try { return await register(group, key); } catch { return false; }
}

export async function turnOffAlerts(group: string) {
  const key = read(ON)[norm(group)];
  const sub = await current();
  if (key && sub && !(await call({ action: 'unsubscribe', group: key, endpoint: sub.endpoint }))?.ok) return false;
  write(ON, group);
  return true;
}

/** In someone's room: keep the group's key for when this phone opens the room, and follow it if alerts are on. */
export function adoptGroupKey(group: string, key: string) {
  write(KEYS, group, key);
  if (alertsOn(group) && read(ON)[norm(group)] !== key) void register(group, key).catch(() => {});
}

/** How many other phones in the group have alerts on; null if the server can't be reached. */
export const countAlerts = async (group: string) => (await call({ action: 'count', group: groupKey(group), endpoint: (await current())?.endpoint }))?.count ?? null;
/** Tells the group the room is open. Returns how many phones got it; null if it failed. */
export const callGroup = async (group: string, code: string, host: string) =>
  (await call({ action: 'notify', group: groupKey(group), name: group.trim(), code, host, endpoint: (await current())?.endpoint }))?.sent ?? null;
