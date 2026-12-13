import { readMatchups, readPlays, readScoreboard } from './nflmeta.ts'

const supabaseUrl = Deno.env.get('SUPABASE_URL')
const ownerId = Deno.env.get('BARRIVALS_OWNER_ID')
const origin = Deno.env.get('BARRIVALS_LIVE_ORIGIN')
const providerKey = Deno.env.get('NFLMETA_API_KEY')

Deno.serve(async request => {
  const cors = {
    'Access-Control-Allow-Origin': origin ?? '',
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Access-Control-Allow-Headers': 'authorization, apikey',
    'Cache-Control': 'no-store',
    'Vary': 'Origin',
  }
  const json = (data: unknown, status = 200) => Response.json(data, { status, headers: cors })
  if (!origin || request.headers.get('Origin') !== origin) return json({ error: 'Origin not allowed.' }, 403)
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors })
  if (request.method !== 'GET') return json({ error: 'Method not allowed.' }, 405)

  if (!supabaseUrl || !ownerId) return json({ error: 'Private Live NFL is not configured.' }, 503)
  const authorization = request.headers.get('Authorization')
  const apikey = request.headers.get('apikey')
  if (!authorization?.startsWith('Bearer ') || !apikey) return json({ error: 'Sign in to use Live NFL.' }, 401)

  try {
    const auth = await fetch(new URL('/auth/v1/user', supabaseUrl), {
      headers: { Authorization: authorization, apikey },
      signal: AbortSignal.timeout(8_000),
    })
    if (auth.status === 401 || auth.status === 403) return json({ error: 'Sign in again to use Live NFL.' }, 401)
    if (!auth.ok) return json({ error: 'Could not verify your sign-in.' }, 502)
    const user = await auth.json()
    if (user.id !== ownerId) return json({ error: 'Only the BarRivals owner can use Live NFL.' }, 403)

    const { searchParams } = new URL(request.url)
    const action = searchParams.get('action')
    if (action === 'session') return json({ ready: Boolean(providerKey) })
    if (!providerKey) return json({ error: 'NFLMeta has not been configured.' }, 503)

    const game = searchParams.get('game') ?? ''
    const gameId = Number(game)
    const upstream = new URL('https://nflmeta.org')
    if (action === 'games') {
      upstream.pathname = '/api/v1/live-scores'
    } else if (action === 'scoreboard' && /^[1-9]\d*$/.test(game) && Number.isSafeInteger(gameId)) {
      upstream.pathname = '/api/v1/live-scores'
      upstream.searchParams.set('game_id', game)
    } else if (action === 'plays' && /^[1-9]\d*$/.test(game) && Number.isSafeInteger(gameId)) {
      upstream.pathname = '/api/v1/plays'
      upstream.search = new URLSearchParams({ game_id: game, order: 'desc', limit: '6', skip_markers: 'true' }).toString()
    } else {
      return json({ error: 'Invalid Live NFL request.' }, 400)
    }

    const feed = await fetch(upstream, {
      headers: { 'X-NFLMeta-Key': providerKey, Accept: 'application/json' },
      signal: AbortSignal.timeout(8_000),
    })
    if (feed.status === 429) {
      const retry = feed.headers.get('Retry-After') ?? ''
      const seconds = Number(retry)
      const retryAfter = /^\d+$/.test(retry) && Number.isSafeInteger(seconds) ? Math.max(30, seconds) : 60
      return json({ error: 'NFLMeta is rate limited. You can enter the result manually.', retryAfter }, 429)
    }
    if (feed.status === 401 || feed.status === 402 || feed.status === 403) {
      return json({ error: 'Check the NFLMeta key and free-tier activation.' }, 503)
    }
    if (!feed.ok) return json({ error: 'NFLMeta is unavailable for this request.' }, 502)
    const data: unknown = await feed.json()
    if (action === 'games') return json(readMatchups(data))
    return json(action === 'scoreboard' ? readScoreboard(data, gameId) : readPlays(data, gameId))
  } catch {
    return json({ error: 'Could not fetch Live NFL data. You can enter the result manually.' }, 502)
  }
})
