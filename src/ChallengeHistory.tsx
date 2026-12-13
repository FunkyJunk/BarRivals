import { Trophy } from 'lucide-react'
import type { Game, Member } from './game'

export function ChallengeHistory({ game, members }: { game: Game; members: Member[] }) {
  const finished = game.challenges.filter(challenge => challenge.status === 'resolved' || challenge.status === 'expired').reverse()
  const name = (id: string) => members.find(member => member.id === id)?.name ?? 'Player'
  return <section className="panel" aria-label="Challenge history">
    <div className="panel-heading"><h2><Trophy size={19} /> Challenge history</h2></div>
    {finished.length ? <div className="challenge-ledger">
      {finished.map(challenge => {
        const resolved = challenge.status === 'resolved'
        const result = !resolved ? 'NO CONTEST' : challenge.correct ? 'PREDICTION WON' : 'OPPOSITION WON'
        const outcomes = game.playOutcomes?.[challenge.play] ?? (challenge.play === game.play - 1 ? game.outcomes : undefined)
        const players = [{ id: challenge.author, role: 'Posted', won: challenge.correct, count: challenge.accepted.length },
          ...challenge.accepted.map(id => ({ id, role: 'Opposed', won: !challenge.correct, count: 1 }))]
        return <article className="challenge ledger-entry" key={challenge.id}>
          <div className="challenge-top">
            <div className="challenge-name"><strong>{challenge.prediction}</strong><span>Play {challenge.play}</span></div>
            <span className={`pill ${resolved && challenge.correct ? 'live' : resolved ? 'warm' : ''}`}>{result}</span>
          </div>
          {resolved && outcomes && <p className="ledger-outcomes">Confirmed · {outcomes.join(' · ') || 'No listed outcome'}</p>}
          <ul className="ledger-players">{players.map(({ id, role, count, won }) => <li key={id}>
            <span><strong>{name(id)}</strong> <small>{role}</small></span>
            <span className={resolved ? won ? 'positive' : 'negative' : 'muted'}>
              {resolved ? `${count} ${won ? 'win' : 'loss'}${count === 1 ? '' : won ? 's' : 'es'}` : 'Unscored'}
            </span>
          </li>)}</ul>
          {!challenge.accepted.length && <p className="ledger-outcomes">No challengers accepted.</p>}
        </article>
      })}
    </div> : <p className="empty">Finished challenges will appear here.</p>}
  </section>
}
