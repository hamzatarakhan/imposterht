// Private usage stats for the owner's /stats page. The password is the STATS_PASSWORD secret; app_events itself has no public read.
const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version',
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })

const sha = async (s: string) => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))
/** Compares hashes byte by byte so timing says nothing about the password. */
async function same(a: string, b: string) {
  const [x, y] = await Promise.all([sha(a), sha(b)])
  return x.reduce((diff, v, i) => diff | (v ^ y[i]), 0) === 0
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: corsHeaders })
  if (req.method !== 'POST') return json({ error: 'method' }, 405)
  const expected = Deno.env.get('STATS_PASSWORD')
  if (!expected) return json({ error: 'not_configured' }, 503)
  const { password } = await req.json().catch(() => ({}))
  if (typeof password !== 'string' || !(await same(password, expected))) {
    await new Promise((r) => setTimeout(r, 1000)) // slows down guessing
    return json({ error: 'wrong_password' }, 401)
  }

  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
  const since = new Date(Date.now() - 30 * 86400_000).toISOString()
  const rows: unknown[] = []
  // ponytail: reads up to 20k raw rows and lets the page count them; move to a SQL view if the app outgrows that
  for (let from = 0; from < 20_000; from += 1000) {
    const res = await fetch(
      `${Deno.env.get('SUPABASE_URL')}/rest/v1/app_events?select=created_at,kind,device_id,user_name,game,group_name,players,detail&created_at=gte.${since}&order=created_at.desc&limit=1000&offset=${from}`,
      { headers: { apikey: key, Authorization: `Bearer ${key}` } },
    )
    if (!res.ok) { console.error('app-stats read failed', res.status, await res.text()); return json({ error: 'read_failed' }, 500) }
    const page = await res.json()
    rows.push(...page)
    if (page.length < 1000) break
  }
  return json({ rows })
})
