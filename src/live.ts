import type { BroadcastSnapshot, LiveMatch, LivePlay } from '../supabase/functions/nfl-live/nflmeta'
import type { Prediction } from './game'

export type { LiveMatch, LivePlay }

export function suggestedOutcomes(play: LivePlay): Prediction[] {
  const results: Prediction[] = []
  if (play.type === 'pass' && !play.sack) results.push('Pass')
  if (play.type === 'run') results.push('Run')
  if (play.firstDown) results.push('First down')
  if (play.touchdown) results.push('Touchdown')
  if (play.sack) results.push('Sack')
  if (play.interception) results.push('Interception')
  if (play.fumble) results.push('Fumble')
  if (play.fieldGoalMade) results.push('Field goal')
  if (play.type === 'punt') results.push('Punt')
  if (play.incomplete && !play.interception) results.push('Incomplete pass')
  return results
}

export function createLiveClient(project: string, key: string) {
  const headers = { apikey: key }
  let accessToken = ''
  let refreshToken = ''
  let expiresAt = 0
  let retryAt = 0

  async function authenticate(params: URLSearchParams, credentials: object) {
    const url = new URL('/auth/v1/token', project)
    url.search = params.toString()
    const response = await fetch(url, {
      method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify(credentials),
      signal: AbortSignal.timeout(10_000),
    })
    if (!response.ok) throw new Error('Sign-in failed. Check your credentials and try again.')
    const data = await response.json()
    if (!data.access_token || !data.refresh_token || !Number.isFinite(data.expires_in)) throw new Error('Sign-in response was incomplete.')
    accessToken = data.access_token
    refreshToken = data.refresh_token
    expiresAt = Date.now() + data.expires_in * 1_000
  }

  async function request<T>(action: string, game?: number, signal?: AbortSignal): Promise<T> {
    if (Date.now() < retryAt) throw new Error('NFLMeta is rate limited. You can enter the result manually.')
    if (action !== 'session' && Date.now() >= expiresAt - 30_000) {
      await authenticate(new URLSearchParams({ grant_type: 'refresh_token' }), { refresh_token: refreshToken })
    }
    const url = new URL('/functions/v1/nfl-live', project)
    url.searchParams.set('action', action)
    if (game !== undefined) url.searchParams.set('game', String(game))
    const timeout = AbortSignal.timeout(18_000)
    const response = await fetch(url, {
      headers: { ...headers, Authorization: `Bearer ${accessToken}` },
      signal: signal ? AbortSignal.any([timeout, signal]) : timeout,
    })
    const data = await response.json().catch(() => null)
    if (!response.ok) {
      if (response.status === 429) retryAt = Date.now() + (typeof data?.retryAfter === 'number' ? data.retryAfter : 60) * 1_000
      throw new Error(data?.error || 'Could not reach Live NFL. Try again or enter the result manually.')
    }
    return data as T
  }

  return {
    async signIn(email: string, password: string) {
      await authenticate(new URLSearchParams({ grant_type: 'password' }), { email, password })
      return request<{ ready: boolean }>('session')
    },
    games(signal: AbortSignal) { return request<LiveMatch[]>('games', undefined, signal) },
    plays(game: number, signal: AbortSignal) { return request<LivePlay[]>('plays', game, signal) },
    scoreboard(game: number, signal: AbortSignal) { return request<BroadcastSnapshot[]>('scoreboard', game, signal) },
  }
}

export type LiveClient = ReturnType<typeof createLiveClient>
