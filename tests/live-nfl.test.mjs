import assert from 'node:assert/strict'
import test from 'node:test'
import { confirmPlay, lockPlay, newGame } from '../src/game.ts'
import { suggestedOutcomes } from '../src/live.ts'
import { readMatchups, readPlays, readScoreboard } from '../supabase/functions/nfl-live/nflmeta.ts'
import { fieldPosition } from '../src/football.ts'

const gameId = 21390
const livePlay = {
  game_id: gameId, play_number: 62, quarter: 1, game_clock: '14:55',
  play_type: 'pass', description: 'Complete for 14 yards and a first down.',
  first_down: true, provisional: true,
}

test('live matchup options contain only scheduled and in-progress games', () => {
  const row = { away_team: { name: 'Chargers' }, home_team: { name: 'Texans' }, status_detail: 'Q1' }
  assert.deepEqual(readMatchups({ data: [
    { ...row, game_id: 8, phase: 'pre' }, { ...row, game_id: 9, phase: 'in' },
    { ...row, game_id: 7, phase: 'post' }, { ...row, game_id: 10, phase: 'in', away_team: null },
  ] }).map(match => [match.id, match.teams]), [[9, ['Chargers', 'Texans']], [8, ['Chargers', 'Texans']]])
})

test('scoreboard uses the reported current field position, including the goal line', () => {
  const row = {
    game_id: gameId, phase: 'in', period: 3, clock: '6:42',
    away_team: { name: 'Chargers', abbr: 'LAC', score: 17 },
    home_team: { name: 'Texans', abbr: 'HOU', score: 14 },
    situation: { possession_abbr: 'LAC', down: 2, distance: 7, yardline_100: 0, field_position_source: 'situation_text' },
    play_sync: { status: 'matched' }, observed_at: '2026-12-13T20:00:00Z',
  }
  const [board] = readScoreboard({ data: [row] }, gameId)
  assert.deepEqual(board.score, [17, 14])
  assert.equal(board.possession, 0)
  assert.equal(board.yardsToGoal, 0)
  const [unknown] = readScoreboard({ data: [{ ...row, situation: { ...row.situation, field_position_source: null } }] }, gameId)
  assert.equal(unknown.yardsToGoal, null)
  assert.deepEqual(fieldPosition(0, 58, 7), { ball: 42, line: 49 })
  assert.deepEqual(fieldPosition(1, 58, 7), { ball: 58, line: 51 })
  assert.deepEqual(fieldPosition(0, 2, 10), { ball: 98, line: 100 })
})

test('real play flags can suggest several outcomes while administrative and wrong-game rows are excluded', () => {
  const plays = readPlays({ data: [
    livePlay,
    { ...livePlay, play_number: 71, sack: true, fumble: true },
    { ...livePlay, play_number: 66, type: null, play_type: 'no_play' },
    { ...livePlay, play_number: 70, play_type: null },
    { ...livePlay, play_number: 74, game_id: gameId + 1 },
  ] }, gameId)
  assert.deepEqual(plays.map(play => play.number), [71, 62])
  assert.deepEqual(suggestedOutcomes(plays[1]), ['Pass', 'First down'])
  assert.deepEqual(suggestedOutcomes(plays[0]), ['First down', 'Sack', 'Fumble'])
  assert.equal(plays[1].provisional, true)
  assert.throws(() => readPlays({ error: 'provider error' }, gameId), /unexpected response/)
})

test('touchdowns and incompletions are distinct fields and a missed kick is never suggested as made', () => {
  const [pass] = readPlays({ data: [{ ...livePlay, first_down: null, incomplete_pass: true }] }, gameId)
  assert.deepEqual(suggestedOutcomes(pass), ['Pass', 'Incomplete pass'])
  const [touchdown] = readPlays({ data: [{ ...livePlay, play_type: 'run', rush_touchdown: true }] }, gameId)
  assert.deepEqual(suggestedOutcomes(touchdown), ['Run', 'First down', 'Touchdown'])
  const [made, missed] = readPlays({ data: [
    { ...livePlay, play_number: 72, play_type: 'field_goal', first_down: false, field_goal_result: 'made' },
    { ...livePlay, play_type: 'field_goal', first_down: false, field_goal_result: 'missed' },
  ] }, gameId)
  assert.deepEqual(suggestedOutcomes(made), ['Field goal'])
  assert.deepEqual(suggestedOutcomes(missed), [])
})

test('a provider play needs a manual lock, cannot score twice, and is optional for a manual result', () => {
  const game = { ...newGame('nfl', [], Date.now(), ['Chargers', 'Texans']), liveGameId: gameId }
  assert.equal(confirmPlay(game, ['Pass'], 62), game)
  const final = confirmPlay(lockPlay(game), ['Pass', 'First down'], 62)
  assert.deepEqual(final.liveResults, { 1: 62 })
  assert.deepEqual(final.playOutcomes, { 1: ['Pass', 'First down'] })
  const locked = lockPlay(final)
  assert.equal(confirmPlay(locked, ['Pass'], 62), locked)
  assert.equal(confirmPlay(locked, ['Run']).play, 3)
})

test('the edge handler requires an allowed origin and valid owner before contacting NFLMeta', async t => {
  const env = {
    SUPABASE_URL: 'https://project.supabase.co', BARRIVALS_OWNER_ID: 'owner-uuid',
    BARRIVALS_LIVE_ORIGIN: 'http://localhost:5174', NFLMETA_API_KEY: 'server-fixture-key',
  }
  let handle
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    if (url.hostname === 'project.supabase.co') {
      const token = options.headers.Authorization
      if (token === 'Bearer owner-session') return Response.json({ id: 'owner-uuid' })
      if (token === 'Bearer member-session') return Response.json({ id: 'member-uuid' })
      return new Response(null, { status: 401 })
    }
    assert.equal(url.hostname, 'nflmeta.org')
    assert.equal(url.pathname, '/api/v1/plays')
    assert.equal(url.search, '?game_id=21390&order=desc&limit=6&skip_markers=true')
    assert.equal(options.headers['X-NFLMeta-Key'], 'server-fixture-key')
    return Response.json({ data: [livePlay] })
  })
  globalThis.Deno = { env: { get: name => env[name] }, serve: callback => { handle = callback } }
  t.after(() => { delete globalThis.Deno })
  await import('../supabase/functions/nfl-live/index.ts')
  const send = (token, origin = env.BARRIVALS_LIVE_ORIGIN, game = gameId) => handle(new Request(
    `https://project.supabase.co/functions/v1/nfl-live?action=plays&game=${game}`,
    { headers: { Origin: origin, Authorization: `Bearer ${token}`, apikey: 'public-fixture-key' } },
  ))
  assert.equal((await send('owner-session', 'https://public.example')).status, 403)
  assert.equal((await send('bad-session')).status, 401)
  assert.equal((await send('member-session')).status, 403)
  assert.equal((await send('owner-session', env.BARRIVALS_LIVE_ORIGIN, 'bad')).status, 400)
  const result = await send('owner-session')
  assert.equal(result.status, 200)
  assert.equal(result.headers.get('Cache-Control'), 'no-store')
  assert.deepEqual((await result.json()).map(play => play.number), [62])
  assert.equal(globalThis.fetch.mock.calls.filter(({ arguments: [url] }) => url.hostname === 'nflmeta.org').length, 1)
})
