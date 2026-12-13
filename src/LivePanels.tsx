import { useCallback, useEffect, useRef, useState } from 'react'
import { RefreshCw } from 'lucide-react'
import { Broadcast } from './Broadcast'
import { suggestedOutcomes, type LiveClient, type LiveMatch, type LivePlay } from './live'
import type { Prediction } from './game'

function useFeed<T>(fetchRows: (signal: AbortSignal) => Promise<T[]>, poll = false) {
  const [rows, setRows] = useState<T[]>([])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(true)
  const [refresh, setRefresh] = useState(0)
  const last = useRef(0)

  useEffect(() => {
    let stopped = false
    let pending = false
    const controller = new AbortController()
    async function load() {
      if (pending || Date.now() - last.current < 5_000) return
      pending = true
      last.current = Date.now()
      setBusy(true)
      try {
        const next = await fetchRows(controller.signal)
        if (!stopped) { setRows(next); setError('') }
      } catch (failure) {
        if (!stopped) setError(failure instanceof Error ? failure.message : 'Could not load Live NFL.')
      } finally {
        pending = false
        if (!stopped) setBusy(false)
      }
    }
    void load()
    const interval = poll ? window.setInterval(() => { if (!document.hidden) void load() }, 30_000) : undefined
    return () => { stopped = true; controller.abort(); window.clearInterval(interval) }
  }, [fetchRows, poll, refresh])

  return { rows, error, busy, refresh: () => {
    if (!busy && Date.now() - last.current >= 5_000) setRefresh(value => value + 1)
  } }
}

export function LiveMatchup({ fetchGames, selected, onSelect }: {
  fetchGames: LiveClient['games']; selected?: LiveMatch; onSelect: (match: LiveMatch | undefined) => void
}) {
  const { rows, busy, error, refresh } = useFeed(fetchGames)
  return <div className="form">
    <label>NFLMeta matchup<select value={selected?.id ?? ''} onChange={event => onSelect(rows.find(match => match.id === Number(event.target.value)))}>
      <option value="">Choose a scheduled or live game</option>
      {rows.map(match => <option key={match.id} value={match.id}>{match.teams.join(' vs ')}{match.status ? ` · ${match.status}` : ''}</option>)}
    </select></label>
    <button type="button" className="btn secondary tiny" onClick={refresh} disabled={busy}><RefreshCw size={15} /> Refresh matchups</button>
    <p role="status" className="muted">{error || (busy ? 'Loading NFLMeta matchups…' : !rows.length ? 'No scheduled or live games in the feed window.' : 'Matchups provided by NFLMeta.')}</p>
  </div>
}

export function LiveBroadcast({ client, gameId, now }: { client: LiveClient; gameId: number; now: number }) {
  const fetchRows = useCallback((signal: AbortSignal) => client.scoreboard(gameId, signal), [client, gameId])
  const { rows, error, busy } = useFeed(fetchRows, true)
  const row = rows[0]
  const stale = Boolean(row?.phase === 'in' && (row.stale || row.observedAt === null || now - row.observedAt > 45_000))
  const snapshot = row ? { ...row, stale } : undefined
  return <Broadcast snapshot={snapshot} message={error || (!row ? (busy ? 'Loading NFLMeta scoreboard…' : 'No scoreboard update for this matchup.') : undefined)} />
}

export function LivePlayPicker({ fetchPlays, used, applied, onApply }: {
  fetchPlays: (signal: AbortSignal) => Promise<LivePlay[]>
  used: number[]
  applied?: number
  onApply: (number: number, outcomes: Prediction[]) => void
}) {
  const { rows, busy, error, refresh } = useFeed(fetchPlays, true)
  const [choice, setChoice] = useState<number>()
  const options = rows.filter(play => !used.includes(play.number))
  const selected = options.find(play => play.number === choice)
  const outcomes = selected ? suggestedOutcomes(selected) : []
  const label = (play: LivePlay) => [play.quarter && `Q${play.quarter}`, play.clock, `Play ${play.number}`].filter(Boolean).join(' · ')
  return <div className="live-picker form">
    <div className="live-picker-heading"><strong>NFLMeta play-by-play</strong>
      <button type="button" className="btn secondary tiny" onClick={refresh} disabled={busy}><RefreshCw size={15} /> Refresh plays</button></div>
    <label>Recent plays<select value={selected?.number ?? ''} onChange={event => setChoice(Number(event.target.value))}>
      <option value="">Choose the play you watched</option>
      {options.map(play => <option key={play.number} value={play.number}>{label(play)} · {play.description}</option>)}
    </select></label>
    {selected && <div className="form">
      <p className="muted">{label(selected)} · {selected.provisional ? 'Provisional' : 'Reported'}<br />{selected.description}</p>
      <p className="muted">{outcomes.length ? outcomes.join(' · ') : 'No supported outcomes reported. Use the checkboxes to score manually.'}</p>
      <button type="button" className="btn secondary" onClick={() => onApply(selected.number, outcomes)} disabled={Boolean(error)}>Use suggested outcomes</button>
    </div>}
    {applied !== undefined && <p className="muted">Using NFLMeta play {applied}. Review the checkboxes before confirming.</p>}
    <p role="status" className="muted">{error || (busy ? 'Loading recent plays…' : !options.length ? 'No unrecorded plays available yet.' : 'Recent plays refresh while this dialog is open.')}</p>
  </div>
}
