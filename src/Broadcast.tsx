import type { CSSProperties, ReactNode } from 'react'
import { ArrowLeft, ArrowRight, Radio } from 'lucide-react'
import type { BroadcastSnapshot } from '../supabase/functions/nfl-live/nflmeta'
import { fieldPosition } from './football'

const yardLines = [10, 20, 30, 40, 50, 60, 70, 80, 90]
const ordinal = ['1st', '2nd', '3rd', '4th']

export function Broadcast({ snapshot, demo = false, controls, message }: {
  snapshot?: BroadcastSnapshot
  demo?: boolean
  controls?: ReactNode
  message?: string
}) {
  const { teams, score, quarter, clock, down, distance, possession, yardsToGoal, stale, phase } = snapshot ?? {}
  const position = !stale && possession != null && yardsToGoal != null ? fieldPosition(possession, yardsToGoal, distance ?? null) : undefined
  const downLabel = !stale && down && distance != null ? `${ordinal[down - 1]} & ${distance >= (yardsToGoal ?? Infinity) ? 'Goal' : distance}` : 'Situation unavailable'
  const fieldLabel = position && possession != null && yardsToGoal != null && teams
    ? yardsToGoal === 50 ? 'Midfield' : `${yardsToGoal > 50 ? teams[possession] : teams[possession === 0 ? 1 : 0]} ${Math.min(yardsToGoal, 100 - yardsToGoal)}`
    : 'Ball position unavailable'
  const periodLabel = quarter ? (quarter > 4 ? (quarter === 5 ? 'OT' : `OT${quarter - 4}`) : `Q${quarter}`) : ''
  const clockLabel = phase === 'post' ? 'Final' : phase === 'pre' ? 'Pregame' : [periodLabel, clock].filter(Boolean).join(' · ') || 'Clock unavailable'
  const marker = (value: number) => ({ '--mark': `${value}%` }) as CSSProperties

  return <section className="panel broadcast" aria-label="Football broadcast">
    <div className="panel-heading">
      <h2><Radio size={19} /> Gamecast</h2>
      <span className={`pill ${demo ? 'warm' : 'live'}`}>{demo ? 'SIMULATED FEED' : stale ? 'FEED STALE' : 'NFLMETA FEED'}</span>
    </div>
    <div className="broadcast-body">
      {snapshot && teams && score ? <>
        <div className="scoreboard">
          {teams.map((team, side) => <div className={`score-team side-${side}`} key={team}>
            <span>{!stale && possession === side && <i aria-label="Possession" />}{team}</span>
            <strong>{score[side] ?? '–'}</strong>
          </div>)}
          <div className="game-clock"><span>{clockLabel}</span><strong>{downLabel}</strong></div>
        </div>
        <div className="field" aria-hidden="true">
          <div className="endzone endzone-away" />
          <div className="gridiron">
            {yardLines.map(line => <span key={line} className="yard-line" style={marker(line)}><small>{Math.min(line, 100 - line)}</small></span>)}
            {position?.line != null && <span className="field-first" style={marker(position.line)} />}
            {position && <span className="field-ball" style={marker(position.ball)}>{possession === 0 ? <ArrowRight size={13} /> : <ArrowLeft size={13} />}</span>}
          </div>
          <div className="endzone endzone-home" />
        </div>
        <div className="field-caption">
          <strong>{fieldLabel}</strong>
          {position?.line != null && <span><i className="first-key" /> First-down line</span>}
        </div>
        {snapshot.description && <p className="broadcast-play">{snapshot.description}</p>}
      </> : <p className="muted">{message ?? 'Waiting for the first NFLMeta update.'}</p>}
      {snapshot && message && <p className="muted" role="status">{message}</p>}
      {controls}
    </div>
  </section>
}
