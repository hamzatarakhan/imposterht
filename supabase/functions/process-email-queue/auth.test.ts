import { test, expect } from 'bun:test'

test('queue processing accepts only the configured bearer credential', async () => {
  const source = await Bun.file(`${import.meta.dir}/index.ts`).text()
  const code = new Bun.Transpiler({ loader: 'ts' }).transformSync(source.replace(/^import .*\n/gm, ''))
  let handler: (req: Request) => Promise<Response> = async () => new Response(null, { status: 500 })
  const client = {
    from: () => ({ select: () => ({ single: async () => ({ data: null }) }) }),
    rpc: async () => ({ data: [], error: null }),
  }
  const configuredCredential = 'test-configured-credential'
  new Function('Deno', 'createClient', 'sendLovableEmail', code)(
    {
      env: { get: (name: string) => name === 'SUPABASE_SERVICE_ROLE_KEY' ? configuredCredential : 'test-value' },
      serve: (fn: typeof handler) => { handler = fn },
    },
    () => client,
    async () => { throw new Error('Empty queues must not send') },
  )
  const invoke = (authorization?: string) => handler(new Request('https://test.invalid', {
    method: 'POST',
    headers: authorization ? { Authorization: authorization } : {},
  }))
  expect((await invoke(`Bearer ${configuredCredential}`)).status).toBe(200)
  expect((await invoke()).status).toBe(401)
  expect((await invoke('Bearer wrong-credential')).status).toBe(403)
  const forgedJwt = `eyJhbGciOiJub25lIn0.${btoa(JSON.stringify({ role: 'service_role' }))}.fake`
  expect((await invoke(`Bearer ${forgedJwt}`)).status).toBe(403)
})