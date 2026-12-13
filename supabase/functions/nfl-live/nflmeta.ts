export type LiveMatch = {
  id: number
  teams: [string, string]
  phase: string
  status: string
}

export type LivePlay = {
  number: number
  quarter: number | null
  clock: string | null
  type: string | null
  description: string
  provisional: boolean
  firstDown: boolean
  touchdown: boolean
  sack: boolean
  interception: boolean
  fumble: boolean
  incomplete: boolean
  fieldGoalMade: boolean
}

export type BroadcastSnapshot = {
  teams: [string, string]
  score: [number | null, number | null]
  quarter: number | null
  clock: string | null
  phase: string
  status: string
  possession: 0 | 1 | null
  down: number | null
  distance: number | null
  yardsToGoal: number | null
  observedAt: number | null
  stale: boolean
  description?: string
}

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {}
}

function text(value: unknown, max = 160) {
  return typeof value === 'string' ? value.trim().slice(0, max) : ''
}

function rows(payload: unknown) {
  const data = record(payload).data
  if (!Array.isArray(data)) throw new Error('NFLMeta returned an unexpected response.')
  return data.map(record)
}

export function readMatchups(payload: unknown): LiveMatch[] {
  return rows(payload).flatMap<LiveMatch>(row => {
    const { game_id: id, phase } = row
    const away = text(record(row.away_team).name)
    const home = text(record(row.home_team).name)
    if (typeof id !== 'number' || !Number.isSafeInteger(id) || id < 1 || !away || !home || (phase !== 'pre' && phase !== 'in')) return []
    return [{ id, phase, status: text(row.status_detail), teams: [away, home] }]
  }).sort((a, b) => a.phase.localeCompare(b.phase))
}

function boundedInteger(value: unknown, min: number, max = Number.MAX_SAFE_INTEGER) {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= min && value <= max ? value : null
}

export function readScoreboard(payload: unknown, gameId: number): BroadcastSnapshot[] {
  return rows(payload).flatMap<BroadcastSnapshot>(row => {
    if (row.game_id !== gameId) return []
    const away = record(row.away_team)
    const home = record(row.home_team)
    const teams: [string, string] = [text(away.name), text(home.name)]
    if (!teams.every(Boolean)) return []
    const phase = text(row.phase)
    const situation = record(row.situation)
    const abbreviation = text(situation.possession_abbr)
    const possession = !abbreviation || phase !== 'in' ? null : abbreviation === text(away.abbr) ? 0 : abbreviation === text(home.abbr) ? 1 : null
    const observedAt = Date.parse(text(row.observed_at))
    return [{
      teams, score: [boundedInteger(away.score, 0), boundedInteger(home.score, 0)],
      quarter: boundedInteger(row.period, 1), clock: text(row.clock) || null, phase, status: text(row.status_detail),
      possession, down: possession === null ? null : boundedInteger(situation.down, 1, 4),
      distance: possession === null ? null : boundedInteger(situation.distance, 1),
      yardsToGoal: possession !== null && situation.field_position_source === 'situation_text' ? boundedInteger(situation.yardline_100, 0, 100) : null,
      observedAt: Number.isFinite(observedAt) ? observedAt : null,
      stale: phase === 'in' && record(row.play_sync).status === 'stale',
    }]
  })
}

export function readPlays(payload: unknown, gameId: number): LivePlay[] {
  return rows(payload).flatMap(row => {
    const { game_id, play_number: number } = row
    if (game_id !== gameId || typeof number !== 'number' || !Number.isSafeInteger(number) || number < 1) return []
    const type = text(row.play_type) || null
    const description = text(row.description, 480)
    if (!type || !description || type === 'no_play') return []
    return [{
      number, type, description,
      quarter: typeof row.quarter === 'number' ? row.quarter : null,
      clock: text(row.game_clock) || null,
      provisional: row.provisional === true,
      firstDown: row.first_down === true,
      touchdown: row.touchdown === true || row.pass_touchdown === true || row.rush_touchdown === true || row.return_touchdown === true,
      sack: row.sack === true || type === 'sack',
      interception: row.interception === true,
      fumble: row.fumble === true || row.fumble_lost === true,
      incomplete: row.incomplete_pass === true,
      fieldGoalMade: type === 'field_goal' && text(row.field_goal_result).toLowerCase() === 'made',
    }]
  }).sort((a, b) => b.number - a.number)
}
