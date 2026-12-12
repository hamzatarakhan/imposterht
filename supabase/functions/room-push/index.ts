// "The room is open" web push for Mafia groups. Actions: key, subscribe, unsubscribe, count, notify.
// No accounts: knowing a group's random key (it travels inside the room) is what lets you join or alert that group.
import webpush from 'npm:web-push@3.6.7'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version',
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })

const SUBJECT = 'https://imposter.my'
const WAIT_MS = 60_000 // one alert a minute per group
const MAX_PER_GROUP = 100
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i
// Only real push services: the function must not be usable to call arbitrary addresses.
const PUSH_HOSTS = /^(fcm\.googleapis\.com|([a-z0-9-]+\.)*push\.apple\.com|([a-z0-9-]+\.)*push\.services\.mozilla\.com|([a-z0-9-]+\.)*notify\.windows\.com)$/

interface Sub { endpoint: string; p256dh: string; auth: string }

async function db(path: string, init: { method?: string; body?: unknown; prefer?: string } = {}) {
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
  const res = await fetch(`${Deno.env.get('SUPABASE_URL')}/rest/v1/${path}`, {
    method: init.method ?? 'GET',
    headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', Prefer: init.prefer ?? 'return=representation' },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  })
  const text = await res.text()
  if (!res.ok) throw new Error(`db ${res.status} ${text}`)
  return text ? JSON.parse(text) : []
}

async function vapid(): Promise<{ publicKey: string; privateKey: string }> {
  const read = () => db('push_config?select=public_key,private_key')
  let [row] = await read()
  if (!row) {
    const k = webpush.generateVAPIDKeys()
    await db('push_config?on_conflict=id', { method: 'POST', body: { id: true, public_key: k.publicKey, private_key: k.privateKey }, prefer: 'resolution=ignore-duplicates,return=minimal' })
    ;[row] = await read() // whoever was first wins
  }
  return { publicKey: row.public_key, privateKey: row.private_key }
}

const validEndpoint = (e: unknown): e is string => {
  if (typeof e !== 'string' || e.length > 1000) return false
  try { const u = new URL(e); return u.protocol === 'https:' && !u.port && PUSH_HOSTS.test(u.hostname) } catch { return false }
}
const b64 = (s: unknown, max: number): s is string => typeof s === 'string' && s.length <= max && /^[A-Za-z0-9_-]+=*$/.test(s)
const subs = (group: string): Promise<Sub[]> => db(`push_subscriptions?select=endpoint,p256dh,auth&group_key=eq.${group}&limit=${MAX_PER_GROUP}`)

/** True when this group may be alerted now; claims the slot in the same step. */
async function claim(group: string) {
  const now = new Date()
  const before = new Date(now.getTime() - WAIT_MS).toISOString()
  const moved = await db(`push_calls?group_key=eq.${group}&last_sent=lt.${before}`, { method: 'PATCH', body: { last_sent: now.toISOString() } })
  if (moved.length) return true
  const added = await db('push_calls?on_conflict=group_key', { method: 'POST', body: { group_key: group, last_sent: now.toISOString() }, prefer: 'resolution=ignore-duplicates,return=representation' })
  return added.length > 0
}

async function send(sub: Sub, payload: string, keys: { publicKey: string; privateKey: string }) {
  try {
    const r = webpush.generateRequestDetails({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } }, payload,
      { vapidDetails: { subject: SUBJECT, ...keys }, TTL: 3600, urgency: 'high' })
    const { 'Content-Length': _, ...headers } = r.headers
    const res = await fetch(r.endpoint, { method: 'POST', headers, body: r.body, redirect: 'manual', signal: AbortSignal.timeout(10_000) })
    await res.body?.cancel()
    if (res.status === 404 || res.status === 410) { // turned off or uninstalled
      await db(`push_subscriptions?endpoint=eq.${encodeURIComponent(sub.endpoint)}`, { method: 'DELETE', prefer: 'return=minimal' })
      return false
    }
    if (!res.ok) console.error('push refused', new URL(sub.endpoint).hostname, res.status)
    return res.ok
  } catch (e) { console.error('push failed', String(e)); return false }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: corsHeaders })
  if (req.method !== 'POST') return json({ error: 'method' }, 405)
  const b = await req.json().catch(() => null)
  if (!b || typeof b !== 'object') return json({ error: 'bad_request' }, 400)
  try {
    if (b.action === 'key') return json({ key: (await vapid()).publicKey })
    if (typeof b.group !== 'string' || !UUID.test(b.group)) return json({ error: 'bad_group' }, 400)

    if (b.action === 'subscribe') {
      if (!validEndpoint(b.endpoint) || !b64(b.p256dh, 200) || !b64(b.auth, 100)) return json({ error: 'bad_subscription' }, 400)
      if ((await subs(b.group)).length >= MAX_PER_GROUP) return json({ error: 'group_full' }, 409)
      await db('push_subscriptions?on_conflict=group_key,endpoint', { method: 'POST', body: { group_key: b.group, endpoint: b.endpoint, p256dh: b.p256dh, auth: b.auth }, prefer: 'resolution=merge-duplicates,return=minimal' })
      return json({ ok: true })
    }
    if (b.action === 'unsubscribe') {
      if (!validEndpoint(b.endpoint)) return json({ error: 'bad_subscription' }, 400)
      await db(`push_subscriptions?group_key=eq.${b.group}&endpoint=eq.${encodeURIComponent(b.endpoint)}`, { method: 'DELETE', prefer: 'return=minimal' })
      return json({ ok: true })
    }

    const others = async () => (await subs(b.group)).filter((s) => s.endpoint !== b.endpoint) // not the one calling
    if (b.action === 'count') return json({ count: (await others()).length })
    if (b.action === 'notify') {
      if (typeof b.code !== 'string' || !/^[A-Z0-9]{5}$/.test(b.code)) return json({ error: 'bad_code' }, 400)
      const list = await others()
      if (!list.length) return json({ sent: 0 })
      if (!(await claim(b.group))) return json({ error: 'wait' }, 429)
      const clean = (s: unknown, n: number) => (typeof s === 'string' ? s.trim().slice(0, n) : '')
      const payload = JSON.stringify({ title: `🔪 المافيا${clean(b.name, 40) ? ` · ${clean(b.name, 40)}` : ''}`, body: `${clean(b.host, 20) || 'صاحبك'} فتح الغرفة، يلا فوتوا!`, code: b.code })
      const keys = await vapid()
      const ok = await Promise.all(list.map((s) => send(s, payload, keys)))
      return json({ sent: ok.filter(Boolean).length })
    }
    return json({ error: 'bad_action' }, 400)
  } catch (e) {
    console.error('room-push', String(e))
    return json({ error: 'server' }, 500)
  }
})
