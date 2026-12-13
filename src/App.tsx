import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react'
import QRCode from 'qrcode'
import { ArrowRight, Bell, CalendarDays, Check, ChevronDown, ChevronRight, CircleHelp, Clock3, Flag, History, House, LockKeyhole, Play, Plus, QrCode, Swords, Target, Trophy, Users, X } from 'lucide-react'
import { acceptChallenge, advanceClock, answerRound, confirmPlay, createId, isAdmin, lockPlay, newGame, owner, participant, predictions, questions, score, standings, startRound, winRate, type Challenge, type Game, type Member, type Prediction, type State } from './game'
import { isDemoStorage, loadDemo, readDemo, saveDemo } from './demo'
import { Broadcast } from './Broadcast'
import { ChallengeHistory } from './ChallengeHistory'
import { demoBroadcast, demoFrames } from './football'
import type { LiveClient, LiveMatch } from './live'
import type { LiveBroadcast, LiveMatchup, LivePlayPicker } from './LivePanels'

const base = import.meta.env.BASE_URL
const version = '0.1.0'
const playerKey = import.meta.env.MODE === 'private' ? 'barrivals.private.player' : 'barrivals.player'
const matchups = [['Kansas City', 'Buffalo'], ['Baltimore', 'Cincinnati'], ['Philadelphia', 'Dallas'], ['Detroit', 'Green Bay']]
const nav = [{ id: 'home', label: 'Home', icon: House }, { id: 'game', label: 'Game', icon: Swords }, { id: 'standings', label: 'Standings', icon: Trophy }, { id: 'club', label: 'Club', icon: Users }] as const
type Page = typeof nav[number]['id']
const sheetTitles = { identities: 'Switch player', notices: 'Notifications', start: 'Choose a game', challenge: 'New challenge', confirm: 'Confirm play result', end: 'End this game?', invite: 'Single-use invitation', correction: 'Correct scores', history: 'Final standings' }
type Sheet = keyof typeof sheetTitles
type Change = (state: State, time: number) => State

function Avatar({ member, online }: { member?: Member; online?: boolean }) {
  return <span className={`avatar ${member?.color ?? 'gold'}`} aria-hidden="true">
    {member?.name.trim().split(/\s+/).map(word => word[0]).slice(0, 2).join('').toUpperCase() ?? '?'}{online && <i />}
  </span>
}

function Modal({ title, close, status, children }: { title: string; close: () => void; status: string; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => { dialog.current?.showModal() }, [])
  return <dialog ref={dialog} aria-labelledby="sheet-title" onClose={close} onClick={event => { if (event.target === event.currentTarget) close() }}>
    <div className="sheet"><div className="sheet-heading"><h2 id="sheet-title">{title}</h2>
      <button className="icon-btn" aria-label="Close dialog" onClick={close}><X size={19} /></button></div>{children}
      {status && <p className="sheet-status" role="status">{status}</p>}</div>
  </dialog>
}

function Panel({ title, icon, extra, children }: { title: string; icon: ReactNode; extra?: ReactNode; children: ReactNode }) {
  return <section className="panel"><div className="panel-heading"><h2>{icon}{title}</h2>{extra}</div>{children}</section>
}

function Standings({ game, members, compact }: { game: Game; members: Member[]; compact?: boolean }) {
  const rows = standings(game)
  return <div className="table-wrap"><table>
    <thead><tr><th scope="col">Rank</th><th scope="col">Player</th><th scope="col">W</th><th scope="col">L</th><th scope="col">Win %</th></tr></thead>
    <tbody>{(compact ? rows.slice(0, 3) : rows).map((row, index) => {
      const member = members.find(item => item.id === row.id)
      return <tr key={row.id}><td className={index === 0 ? 'gold-text' : ''}>{index + 1}</td><th scope="row"><Avatar member={member} />{member?.name}</th>
        <td className="positive">{row.wins}</td><td>{row.losses}</td><td>{Math.round(winRate(row) * 100)}%</td></tr>
    })}</tbody>
  </table></div>
}

type PrivateFeatures = { client: LiveClient; Matchup: typeof LiveMatchup; PlayPicker: typeof LivePlayPicker; Gamecast: typeof LiveBroadcast }

export default function App({ privateFeatures }: { privateFeatures?: PrivateFeatures }) {
  const features = import.meta.env.MODE === 'private' ? privateFeatures : undefined
  const live = features?.client
  const [state, setState] = useState(loadDemo)
  const latest = useRef(state)
  const [player, setPlayer] = useState(() => sessionStorage.getItem(playerKey) || owner)
  const [page, setPage] = useState<Page>('home')
  const [sheet, setSheet] = useState<Sheet | null>(null)
  const [now, setNow] = useState(Date.now)
  const [toast, setToast] = useState('')
  const [picked, setPicked] = useState<Prediction[]>([])
  const [confirming, setConfirming] = useState<{ id: string; play: number }>()
  const [sourcePlay, setSourcePlay] = useState<number>()
  const [gameKind, setGameKind] = useState<Game['kind']>('nfl')
  const [matchup, setMatchup] = useState('0')
  const [liveMatch, setLiveMatch] = useState<LiveMatch>()
  const [selectedGame, setSelectedGame] = useState('')
  const [headToHead, setHeadToHead] = useState('')
  const [inviteToken, setInviteToken] = useState('')
  const [qr, setQr] = useState('')
  const [inviteEntry, setInviteEntry] = useState(() => new URLSearchParams(location.hash.slice(1)).get('invite') ?? '')

  useEffect(() => {
    saveDemo(latest.current)
    const sync = (event: StorageEvent) => {
      if (isDemoStorage(event)) { latest.current = loadDemo(); setState(latest.current) }
    }
    const timer = window.setInterval(() => setNow(Date.now()), 500)
    window.addEventListener('storage', sync)
    return () => { window.clearInterval(timer); window.removeEventListener('storage', sync) }
  }, [])

  function update(change: Change, after?: (success: boolean) => void) {
    const commit = () => {
      const current = (navigator.locks && readDemo()) || latest.current
      const time = Date.now()
      const active = current.game && advanceClock(current.game, time)
      const clocked = active === current.game ? current : { ...current, game: active }
      const next = change(clocked, time)
      if (next !== current) saveDemo(next)
      latest.current = next
      setState(next)
      after?.(next !== clocked)
    }
    if (navigator.locks) void navigator.locks.request('barrivals.demo', commit)
    else commit()
  }

  const game = state.game && advanceClock(state.game, now)
  const liveGameId = game?.liveGameId
  const fetchPlays = useMemo(() => live && liveGameId
    ? (signal: AbortSignal) => live.plays(liveGameId, signal)
    : undefined, [live, liveGameId])
  const me = state.members.find(member => member.id === player)
  const hasAccess = me?.status === 'approved'
  const host = isAdmin(player)
  const playing = participant(state, player)
  const online = state.members.filter(member => member.online && member.status === 'approved')
  const notices = state.notices.filter(notice => notice.recipients.includes(player))
  const unread = notices.filter(notice => !notice.read.includes(player)).length
  const historyResult = state.history.find(result => result.game.id === selectedGame)
  const leaderboard = selectedGame ? historyResult?.game : game
  const round = game?.rounds.at(-1)
  const invite = state.invites.find(item => item.token === inviteToken)
  const inviteUrl = invite ? `${location.origin}${base}#invite=${encodeURIComponent(invite.token)}` : ''
  const memberName = (id: string) => state.members.find(member => member.id === id)?.name ?? 'Player'
  const challenges = game?.challenges.filter(item => item.play === game.play && item.status !== 'expired').reverse() ?? []

  useEffect(() => {
    let active = true
    setQr('')
    if (inviteUrl) QRCode.toDataURL(inviteUrl, { width: 240, margin: 2 }).then(url => { if (active) setQr(url) }).catch(() => {})
    return () => { active = false }
  }, [inviteUrl])

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(''), 3_500)
    return () => window.clearTimeout(timer)
  }, [toast])

  function navigate(next: Page) {
    setPage(next)
    if (next === 'standings') { setSelectedGame(''); setHeadToHead('') }
    window.scrollTo(0, 0)
  }

  function switchPlayer(id: string) {
    setPlayer(id)
    sessionStorage.setItem(playerKey, id)
    setSheet(null)
  }

  function notify(current: State, time: number, title: string, message: string, recipients: string[]) {
    return [{ id: createId(), time, title, message, recipients, read: [] }, ...current.notices]
  }

  function changeGame(change: (active: Game, time: number) => Game, admin = false, message?: string) {
    update((current, time) => {
      if (!current.game || current.game.id !== game?.id || (admin ? !host : !participant(current, player))) return current
      const next = change(current.game, time)
      return next === current.game ? current : { ...current, game: next }
    }, success => { if (message) setToast(success ? message : 'That action is no longer available.') })
  }


  function start(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const linked = gameKind === 'nfl' && matchup === 'live' ? live && liveMatch : undefined
    const teams = linked?.teams ?? (matchup === 'custom'
      ? [String(data.get('away')).trim(), String(data.get('home')).trim()] as [string, string]
      : matchups[Number(matchup)] as [string, string] | undefined)
    if (gameKind === 'nfl' && (!teams?.every(Boolean) || teams[0].toLowerCase() === teams[1].toLowerCase())) {
      setToast(matchup === 'live' ? 'Choose an NFLMeta matchup.' : 'Enter two different teams.')
      return
    }
    update((current, time) => {
      if (!host || current.game) return current
      const next = newGame(gameKind, current.members, time, gameKind === 'nfl' ? teams : undefined)
      if (linked) next.liveGameId = linked.id
      return { ...current, game: next, notices: notify(current, time, 'Game started', next.title, next.participants) }
    }, success => { if (success) { setSheet(null); navigate('game') } })
  }

  function end() {
    update((current, time) => {
      if (!host || !current.game || current.game.id !== game?.id) return current
      const active = current.game
      const final = { ...active, challenges: active.challenges.map(challenge =>
        challenge.status === 'resolved' ? challenge : { ...challenge, status: 'expired' as const }) }
      return {
        ...current, game: null, history: [{ game: final, ended: time }, ...current.history],
        notices: notify(current, time, 'Game ended', `${active.title} · Final standings are available.`, active.participants),
      }
    }, success => { if (success) { setSheet(null); navigate('home'); setToast('Final standings saved.') } })
  }

  function post(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const prediction = data.get('prediction') as Prediction
    const limit = Number(data.get('limit'))
    const duration = Number(data.get('duration'))
    update((current, time) => {
      const active = current.game
      if (!active || active.id !== game?.id || active.play !== game.play || active.kind !== 'nfl' || active.locked || !participant(current, player)
        || !predictions.includes(prediction) || limit < 1 || limit >= active.participants.length
        || !Number.isInteger(limit) || ![30, 60, 120, 180].includes(duration)) return current
      const challenge: Challenge = {
        id: createId(), author: player, prediction, limit, accepted: [],
        expires: time + duration * 1_000, status: 'open', play: active.play,
      }
      return { ...current, game: { ...active, challenges: [...active.challenges, challenge] },
        notices: notify(current, time, 'New challenge', `${memberName(player)} predicts ${prediction.toLowerCase()}.`, active.participants) }
    }, success => { if (success) { setSheet(null); setToast('Challenge posted.') } else setToast('Challenges are closed for this play.') })
  }

  function confirm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    update((current, time) => {
      if (!host || !current.game?.locked || current.game.id !== confirming?.id || current.game.play !== confirming.play) return current
      const active = current.game
      const next = confirmPlay(active, picked, sourcePlay)
      if (next === active) return current
      return { ...current, game: next,
        notices: notify(current, time, `Play ${active.play} confirmed`, picked.join(' · ') || 'No listed outcome', active.participants) }
    }, success => {
      if (success) { setSheet(null); setToast('Result confirmed. Standings updated.') }
      else setToast('This play is no longer available to confirm.')
    })
  }

  function openConfirmation(active: Game) {
    setConfirming({ id: active.id, play: active.play })
    setPicked([])
    setSourcePlay(undefined)
    setSheet('confirm')
  }

  function correct(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const id = String(data.get('player'))
    const opponent = String(data.get('opponent') || '') || undefined
    const wins = Number(data.get('wins'))
    const losses = Number(data.get('losses'))
    const reason = String(data.get('reason')).trim()
    update(current => {
      const active = current.game
      if (!host || !active?.participants.includes(id) || active.id !== game?.id || opponent === id
        || (opponent && !active.participants.includes(opponent)) || !reason
        || !Number.isSafeInteger(wins) || !Number.isSafeInteger(losses) || (!wins && !losses)) return current
      const corrected = { ...active, corrections: [...active.corrections, { player: id, opponent, wins, losses, reason }] }
      const valid = (member: string, against?: string) => {
        const record = score(corrected, member, against)
        return record.wins >= 0 && record.losses >= 0
      }
      if (!valid(id) || (opponent && (!valid(opponent) || !valid(id, opponent) || !valid(opponent, id)))) return current
      return { ...current, game: corrected }
    }, success => {
      if (success) { setSheet(null); setToast('Score correction saved.') }
      else setToast('Check the players and score changes. Records cannot go below zero.')
    })
  }

  function newInvite() {
    const token = createId()
    update((current, time) => host ? { ...current, invites: [{ token, created: time }, ...current.invites] } : current,
      success => { if (success) { setInviteToken(token); setSheet('invite') } })
  }

  function leaveInvite() {
    setInviteEntry('')
    history.replaceState(null, '', location.pathname + location.search)
  }

  function requestMembership(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const name = String(new FormData(event.currentTarget).get('name')).trim()
    if (!name) return
    const id = createId()
    update((current, time) => {
      const invite = current.invites.find(item => item.token === inviteEntry)
      if (!invite || invite.revoked || invite.usedBy) return current
      return {
        ...current, members: [...current.members, { id, name, color: 'blue', status: 'pending', online: false }],
        invites: current.invites.map(item => item === invite ? { ...item, usedBy: id } : item),
        notices: notify(current, time, 'Membership requested', `${name} is waiting for approval.`, [owner]),
      }
    }, success => {
      if (!success) { setToast('This invitation is invalid or has already been used.'); return }
      leaveInvite()
      switchPlayer(id)
      navigate('home')
      setToast('Membership request sent to David.')
    })
  }

  function openNotices() {
    setSheet('notices')
    update(current => ({ ...current, notices: current.notices.map(notice => notice.recipients.includes(player) && !notice.read.includes(player)
      ? { ...notice, read: [...notice.read, player] } : notice) }))
  }

  function setMember(id: string, changes: Partial<Pick<Member, 'status' | 'online'>>) {
    update(current => host && id !== owner ? { ...current,
      members: current.members.map(member => member.id === id ? { ...member, ...changes } : member),
    } : current)
  }

  function renderChallenge(challenge: Challenge) {
    const remaining = Math.max(0, Math.ceil((challenge.expires - now) / 1_000))
    const taken = challenge.accepted.includes(player)
    const full = challenge.accepted.length >= challenge.limit
    const available = challenge.status === 'open' && !game?.locked && !full
    return <article className="challenge" key={challenge.id}>
      <div className="challenge-top">
        <span className="challenge-icon"><Target size={21} /></span>
        <div className="challenge-name"><strong>{challenge.prediction}</strong><span>{memberName(challenge.author)}’s prediction</span></div>
        <span className={`pill ${available ? 'warm' : ''}`}>{available ? 'OPEN' : full && challenge.status === 'open' ? 'FILLED' : 'LOCKED'}</span>
      </div>
      <div className="challenge-bottom">
        <span><Users size={15} /> {challenge.accepted.length}/{challenge.limit} accepted</span>
        {challenge.status === 'open' && <span><Clock3 size={15} /> {Math.floor(remaining / 60)}:{String(remaining % 60).padStart(2, '0')}</span>}
        {taken ? <span className="positive"><Check size={15} /> Accepted</span> : available && playing && player !== challenge.author &&
          <button className="btn tiny secondary" title={`Take the opposing position on ${challenge.prediction.toLowerCase()}`} onClick={() => changeGame((active, time) => acceptChallenge(active, challenge.id, player, time), false, 'Challenge accepted.')}>Accept <ArrowRight size={15} /></button>}
      </div>
      <p className="challenge-opponents">{challenge.accepted.length
        ? `Opposed by ${challenge.accepted.map(memberName).join(', ')}`
        : 'No opponents yet'}</p>
    </article>
  }

  function renderBroadcast() {
    if (game?.kind !== 'nfl' || !game.teams) return null
    if (game.liveGameId && features) return <features.Gamecast key={game.liveGameId} now={now} client={features.client} gameId={game.liveGameId} />
    if (live) return null
    const snap = game.demoSnap ?? 0
    const last = snap >= demoFrames.length - 1
    return <Broadcast snapshot={demoBroadcast(snap, game.teams)} demo controls={host && <button className="btn secondary" disabled={last}
      onClick={() => changeGame(active => (active.demoSnap ?? 0) === snap && !last
        ? { ...active, demoSnap: snap + 1 } : active, true)}><Play size={16} />{last ? 'Demo drive finished' : 'Next demo play'}</button>} />
  }

  function renderHero() {
    return <section className={`hero ${game ? '' : 'waiting'}`}><div className="hero-content">
      <div className="hero-line"><span className={`pill ${game ? 'live' : 'warm'}`}>{game ? <><i /> GAME LIVE</> : <><Clock3 size={13} /> CLUB LOBBY</>}</span>
        {game && <span className="league">{game.kind === 'nfl' ? 'NFL FOOTBALL' : 'TRIVIA'}</span>}</div>
      <h2>{game?.kind === 'nfl' && game.teams ? <>{game.teams[0]} <em>vs</em> {game.teams[1]}</> : game?.title ?? (host ? 'Start a game' : 'Waiting for host')}</h2>
      <p>{game?.kind === 'nfl' ? `Play ${game.play} · ${game.locked ? 'Awaiting result' : 'Predictions open'}`
        : game ? `${game.rounds.length} of ${questions.length} questions`
        : me?.status === 'pending' ? 'David will review your membership request.'
        : host ? 'Choose a game to open the room.' : 'David will start the next game.'}</p>
      {game ? (page === 'home' && <button className="btn primary" onClick={() => navigate('game')}>Enter game <ArrowRight size={17} /></button>)
        : host && <button className="btn primary" onClick={() => { setGameKind('nfl'); setSheet('start') }}><Play size={16} fill="currentColor" /> Choose game</button>}
    </div></section>
  }

  function renderTrivia() {
    if (!game) return null
    const question = round && questions[round.question]
    const choice = round?.answers.find(answer => answer.player === player)?.choice
    return <Panel title="Trivia round" icon={<CircleHelp size={19} />} extra={round && !round.closed && <span className="pill warm"><Clock3 size={15} />{Math.max(0, Math.ceil((round.ends - now) / 1_000))}s</span>}>
      <div className="trivia">
        {question && round ? <>
          <div className="eyebrow">Question {round.question + 1} of {questions.length}</div>
          <h3>{question.prompt}</h3>
          <div className="answer-grid">{question.choices.map((text, index) => <button key={text} disabled={!playing || round.closed || choice !== undefined}
            className={`option ${choice === index ? 'chosen' : ''} ${round.closed && question.answer === index ? 'correct' : ''}`}
            onClick={() => changeGame((active, time) => answerRound(active, player, index, time))}><span>{text}</span>{(choice === index || (round.closed && question.answer === index)) && <Check size={17} />}</button>)}</div>
          <p aria-live="polite">{round.closed ? `Correct answer: ${question.choices[question.answer]}` : choice === undefined
            ? `${round.answers.length} of ${game.participants.length} players answered` : 'Answer locked in.'}</p>
        </> : <p>{host ? 'Each question gives players 20 seconds to answer.' : 'Waiting for David to start the first question.'}</p>}
        {host && (!round || round.closed) && game.rounds.length < questions.length && <button className="btn primary" onClick={() => changeGame(startRound, true)}>
          <Play size={17} />{round ? 'Next question' : 'Start first question'}</button>}
        {round?.closed && game.rounds.length === questions.length && <p>All questions are complete.</p>}
      </div>
    </Panel>
  }

  function showHistory(id: string) {
    setSelectedGame(id)
    setSheet('history')
  }

  const titles = { home: 'Clubhouse', game: 'Game room', standings: 'Standings', club: 'The club' }
  const subtitles = { home: 'Your private game room.', game: game?.kind === 'trivia' ? 'Answer before time runs out.' : 'Make your call before the next play.', standings: 'Game records and head-to-head results.', club: 'Your members and demo session.' }
  const focus = headToHead || (leaderboard?.participants.includes(player) ? player : leaderboard?.participants[0])

  return <>
    <header className="topbar"><div className="top-inner">
      <button className="brand" onClick={() => navigate('home')} aria-label="BarRivals home"><img src={base + 'icon.svg'} alt="" /><span>BAR<span>RIVALS</span></span></button>
      <div className="top-actions">{hasAccess && <button className="icon-btn bell" aria-label={`Notifications${unread ? `, ${unread} unread` : ''}`} onClick={openNotices}><Bell size={20} />{unread > 0 && <i />}</button>}
        <button className="profile" onClick={() => setSheet('identities')} aria-label={`Switch player, currently ${me?.name ?? 'Player'}`}><Avatar member={me} /><span>{me?.name ?? 'Player'}</span><ChevronDown size={16} /></button></div>
    </div></header>
    <main className="shell">
      {inviteEntry ? <Panel title="Join BarRivals" icon={<QrCode size={21} />}>
        <form className="form padded" onSubmit={requestMembership}><label>Your name<input name="name" required maxLength={30} autoComplete="name" /></label>
          <div className="form-actions"><button className="btn quiet" type="button" onClick={leaveInvite}>Back</button><button className="btn primary">Request access</button></div></form>
      </Panel> : !hasAccess ? <Panel title={me?.status === 'pending' ? 'Waiting for approval' : 'Membership unavailable'} icon={<Users size={21} />}>
        <p className="empty">{me?.status === 'pending' ? 'David will review your membership request.' : 'Ask David about your membership.'}</p>
      </Panel> : <>
        <div className="page-head"><div><h1>{titles[page]}</h1><p>{subtitles[page]}</p></div><span className="demo-label"><i /> {live ? 'PRIVATE NFL' : 'LOCAL DEMO'}</span></div>
        {page === 'home' && <>
          {renderHero()}
          {renderBroadcast()}
          <div className="dashboard">
            <div className="column">
              <Panel title="Online members" icon={<Users size={19} />} extra={<span className="pill live"><i />{online.length} ONLINE</span>}>
                <div className="online-list">{online.map(member => <div className="online-person" key={member.id}>
                  <Avatar member={member} online /><span>{member.name}</span>{isAdmin(member.id) && <small>Host</small>}
                </div>)}{!online.length && <p className="muted">No members online.</p>}</div>
              </Panel>
              <Panel title="Recent games" icon={<History size={19} />}>
                {state.history.length ? <div className="list">{state.history.slice(0, 5).map(result => <button key={result.game.id} className="list-row" onClick={() => showHistory(result.game.id)}>
                  <span className="small-icon"><CalendarDays size={18} /></span><span><strong>{result.game.title}</strong>
                    <small>{new Date(result.ended).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} · {result.game.kind === 'nfl' ? 'NFL' : 'Trivia'}</small></span><ChevronRight size={18} />
                </button>)}</div> : <p className="empty">Finished games will appear here.</p>}
              </Panel>
            </div>
            <div className="column">
              <Panel title="Current standings" icon={<Trophy size={19} />} extra={<button className="text-btn" onClick={() => navigate('standings')}>View all <ChevronRight size={15} /></button>}>
                {game ? <Standings game={game} members={state.members} compact /> : <p className="empty">Standings open when a game starts.</p>}
              </Panel>
              {game?.kind === 'nfl' && <Panel title="Play challenges" icon={<Swords size={19} />} extra={<button className="text-btn" onClick={() => navigate('game')}>Game &amp; results <ChevronRight size={15} /></button>}>
                <div className="challenge-list">{challenges.length ? challenges.slice(0, 2).map(renderChallenge) : <p className="muted">No challenges for this play yet.</p>}</div>
              </Panel>}
            </div>
          </div>
        </>}
        {page === 'game' && <>
          {renderHero()}
          {game && host && <div className="host-controls">
            {game.kind === 'nfl' && (game.locked
              ? <button className="btn secondary" onClick={() => openConfirmation(game)}><Check size={17} /> Confirm result</button>
              : <button className="btn secondary" onClick={() => changeGame(active => active.play === game.play ? lockPlay(active) : active, true, 'Play locked.')}><LockKeyhole size={16} /> Lock play</button>)}
            <button className="btn quiet" onClick={() => setSheet('end')}><Flag size={16} /> End game</button>
          </div>}
          {renderBroadcast()}
          {game?.kind === 'nfl' && <Panel title={`Play ${game.play} challenges`} icon={<Swords size={19} />} extra={playing && !game.locked &&
            <button className="btn primary tiny" onClick={() => setSheet('challenge')}><Plus size={17} /> New challenge</button>}>
            <div className="challenge-list">{challenges.length ? challenges.map(renderChallenge) : <p className="muted">{game.locked ? 'This play is locked.' : 'No challenges for this play yet.'}</p>}</div>
            {game.outcomes && <p className="result-line">Last play · {game.outcomes.join(', ') || 'No listed outcome'}</p>}
          </Panel>}
          {game?.kind === 'nfl' && <ChallengeHistory game={game} members={state.members} />}
          {game?.kind === 'trivia' && renderTrivia()}
        </>}
        {page === 'standings' && <div className="column">
          <Panel title="Game leaderboard" icon={<Trophy size={20} />} extra={host && game && !selectedGame && <button className="text-btn" onClick={() => setSheet('correction')}>Correct scores</button>}>
            <div className="picker"><label>Game<select value={selectedGame} onChange={event => { setSelectedGame(event.target.value); setHeadToHead('') }}>
              <option value="">{game ? `Live · ${game.title}` : 'No game in progress'}</option>
              {state.history.map(({ game, ended }) => <option key={game.id} value={game.id}>{game.title} · {new Date(ended).toLocaleDateString()}</option>)}
            </select></label></div>
            {leaderboard ? <Standings game={leaderboard} members={state.members} /> : <p className="empty">Select a completed game or wait for the next one.</p>}
          </Panel>
          {leaderboard && focus && <Panel title="Head-to-head" icon={<Swords size={20} />}>
            <div className="picker"><label>View records for<select value={focus} onChange={event => setHeadToHead(event.target.value)}>
              {leaderboard.participants.map(id => <option key={id} value={id}>{memberName(id)}</option>)}
            </select></label></div>
            <div className="list">{leaderboard.participants.filter(id => id !== focus).map(id => {
              const record = score(leaderboard, focus, id)
              return <div className="list-row" key={id}><Avatar member={state.members.find(member => member.id === id)} /><strong>{memberName(id)}</strong><span className="record">{record.wins} W · {record.losses} L</span></div>
            })}</div>
          </Panel>}
        </div>}
        {page === 'club' && <div className="column">
          <Panel title="Members" icon={<Users size={20} />} extra={host && <button className="btn primary tiny" onClick={newInvite}><QrCode size={17} /> New invite</button>}>
            <div className="list">{state.members.map(member => <div className="list-row member-row" key={member.id}>
              <Avatar member={member} online={member.online && member.status === 'approved'} /><span><strong>{member.name}</strong><small>{isAdmin(member.id) ? 'Owner' : member.status === 'pending' ? 'Pending approval' : member.status === 'disabled' ? 'Disabled' : member.online ? 'Online' : 'Offline'}</small></span>
              {host && member.id !== owner && <div className="row-actions">
                {member.status === 'approved' && <button className="btn quiet tiny" onClick={() => setMember(member.id, { online: !member.online })}>{member.online ? 'Set offline' : 'Set online'}</button>}
                <button className="btn secondary tiny" onClick={() => setMember(member.id, { status: member.status === 'approved' ? 'disabled' : 'approved', online: member.status !== 'approved' })}>{member.status === 'approved' ? 'Disable' : 'Approve'}</button>
              </div>}
            </div>)}</div>
          </Panel>
          {host && state.invites.length > 0 && <Panel title="Invitations" icon={<QrCode size={20} />}><div className="list">
            {state.invites.map(item => <div className="list-row" key={item.token}><span><strong>{item.usedBy ? `Used by ${memberName(item.usedBy)}` : item.revoked ? 'Revoked' : 'Available invitation'}</strong>
              <small>{new Date(item.created).toLocaleString()}</small></span>{!item.usedBy && !item.revoked && <div className="row-actions">
                <button className="btn quiet tiny" onClick={() => update(current => host ? { ...current, invites: current.invites.map(value => value.token === item.token && !value.usedBy ? { ...value, revoked: true } : value) } : current)}>Revoke</button>
                <button className="btn secondary tiny" onClick={() => { setInviteToken(item.token); setSheet('invite') }}>View QR</button></div>}</div>)}
          </div></Panel>}
          <Panel title="Local demo" icon={<Users size={20} />}><div className="padded demo-settings">
            <p>Switch identities to test both sides of a challenge. Demo data is saved in this browser.</p>
            <button className="btn secondary" onClick={() => setSheet('identities')}><Users size={17} /> Switch player</button>
          </div></Panel>
        </div>}
        <footer><span>BarRivals</span><span>v{version}</span></footer>
      </>}
    </main>
    {hasAccess && !inviteEntry && <nav className="nav" aria-label="Main navigation"><div>{nav.map(({ id, label, icon: Icon }) =>
      <button className={page === id ? 'active' : ''} key={id} aria-current={page === id ? 'page' : undefined} onClick={() => navigate(id)}><Icon size={21} /><span>{label}</span></button>)}</div></nav>}
    {sheet && <Modal title={sheetTitles[sheet]} close={() => { setSheet(null); setToast('') }} status={toast}>
      {sheet === 'identities' && <div className="list">{state.members.map(member => <button key={member.id} className="list-row" onClick={() => switchPlayer(member.id)}>
        <Avatar member={member} /><span><strong>{member.name}</strong><small>{isAdmin(member.id) ? 'Administrator' : member.status === 'approved' ? 'Member' : member.status}</small></span>{player === member.id && <Check size={19} />}
      </button>)}</div>}
      {sheet === 'notices' && (notices.length ? <div className="list">{notices.map(notice => <div key={notice.id} className="list-row"><span className="small-icon"><Bell size={16} /></span>
        <span><strong>{notice.title}</strong><small>{notice.message}</small></span></div>)}</div> : <p className="muted">You’re all caught up.</p>)}
      {sheet === 'start' && <form className="form" onSubmit={start}>
        <div className="answer-grid"><button type="button" aria-pressed={gameKind === 'nfl'} className={`option ${gameKind === 'nfl' ? 'chosen' : ''}`} onClick={() => setGameKind('nfl')}><Swords size={18} /> NFL</button>
          <button type="button" aria-pressed={gameKind === 'trivia'} className={`option ${gameKind === 'trivia' ? 'chosen' : ''}`} onClick={() => setGameKind('trivia')}><CircleHelp size={18} /> Trivia</button></div>
        {gameKind === 'nfl' && <><label>Matchup<select value={matchup} onChange={event => setMatchup(event.target.value)}>
          {matchups.map((teams, i) => <option key={teams[0]} value={i}>{teams.join(' vs ')}</option>)}<option value="custom">Enter teams manually</option>
          {live && <option value="live">Choose from NFLMeta</option>}
        </select></label>{matchup === 'custom' && <div className="field-grid"><label>Away team<input name="away" required maxLength={44} /></label><label>Home team<input name="home" required maxLength={44} /></label></div>}
        {features && matchup === 'live' && <features.Matchup fetchGames={features.client.games} selected={liveMatch} onSelect={setLiveMatch} />}</>}
        <button className="btn primary"><Play size={17} /> Start {gameKind === 'nfl' ? 'NFL' : 'trivia'} game</button>
      </form>}
      {sheet === 'challenge' && game && <form className="form" onSubmit={post}>
        <label>Next play prediction<select name="prediction">{predictions.map(prediction => <option key={prediction}>{prediction}</option>)}</select></label>
        <div className="field-grid"><label>Maximum challengers<select name="limit" defaultValue={Math.min(2, game.participants.length - 1)}>
          {Array.from({ length: game.participants.length - 1 }, (_, i) => <option key={i + 1}>{i + 1}</option>)}</select></label>
          <label>Expires after<select name="duration" defaultValue="60"><option value="30">30 seconds</option><option value="60">1 minute</option><option value="120">2 minutes</option><option value="180">3 minutes</option></select></label></div>
        <button className="btn primary" disabled={game.participants.length < 2}><Plus size={17} /> Post challenge</button>
      </form>}
      {sheet === 'confirm' && <form className="form" onSubmit={confirm}><p className="muted">Select every outcome that happened on play {confirming?.play}. Leave all unchecked if none apply.</p>
        {!live && game?.locked && game.id === confirming?.id && game.play === confirming.play &&
          (game.demoSnap ?? 0) > (game.demoSnapAtLock ?? 0) && <button className="btn secondary" type="button"
            onClick={() => setPicked(demoFrames[game.demoSnap ?? 0].outcomes)}>Use current demo play</button>}
        {features && host && game?.locked && game.id === confirming?.id && game.play === confirming.play && fetchPlays &&
          <features.PlayPicker fetchPlays={fetchPlays} used={Object.values(game.liveResults ?? {})} applied={sourcePlay}
            onApply={(number, outcomes) => { setSourcePlay(number); setPicked(outcomes) }} />}
        <div className="answer-grid">{predictions.map(prediction => <label className="check-option" key={prediction}>
          <input type="checkbox" checked={picked.includes(prediction)} onChange={() => setPicked(current => current.includes(prediction)
            ? current.filter(item => item !== prediction) : [...current, prediction])} />{prediction}</label>)}</div>
        <button className="btn primary"><Check size={17} /> Confirm and score</button></form>}
      {sheet === 'end' && <div className="form"><p className="muted">Save the final standings and close the room. Unresolved challenges and unfinished trivia questions are excluded.</p>
        <button className="btn primary" onClick={end}><Flag size={17} /> End and save game</button></div>}
      {sheet === 'correction' && game && <form className="form" onSubmit={correct}>
        <div className="field-grid"><label>Player<select name="player">{game.participants.map(id => <option value={id} key={id}>{memberName(id)}</option>)}</select></label>
          <label>Opponent (optional)<select name="opponent"><option value="">Overall only</option>{game.participants.map(id => <option value={id} key={id}>{memberName(id)}</option>)}</select></label></div>
        <p className="muted">Use positive numbers to add and negative numbers to subtract. An opponent gets the inverse adjustment.</p>
        <div className="field-grid"><label>Wins adjustment<input name="wins" type="number" step="1" defaultValue="0" required /></label><label>Losses adjustment<input name="losses" type="number" step="1" defaultValue="0" required /></label></div>
        <label>Reason<input name="reason" required maxLength={120} /></label><button className="btn primary">Save correction</button>
      </form>}
      {sheet === 'history' && historyResult && <div className="form"><h3>{historyResult.game.title}</h3><Standings game={historyResult.game} members={state.members} />
        {historyResult.game.kind === 'nfl' && <ChallengeHistory game={historyResult.game} members={state.members} />}</div>}
      {sheet === 'invite' && <div className="form invite-content">
        <p className="muted">Open this invitation in the browser that created it. David must approve the request.</p>
        {qr && <img className="qr" src={qr} alt="QR code for the single-use demo invitation" />}
        <input aria-label="Invitation link" readOnly value={inviteUrl} onFocus={event => event.currentTarget.select()} />
        <div className="form-actions"><button className="btn secondary" onClick={() => {
          if (!navigator.clipboard) { setToast('Select the link to copy it.'); return }
          void navigator.clipboard.writeText(inviteUrl).then(() => setToast('Invitation copied.'), () => setToast('Select the link to copy it.'))
        }}>Copy link</button><a className="btn primary" href={inviteUrl} onClick={event => {
          event.preventDefault(); history.pushState(null, '', `#invite=${inviteToken}`); setInviteEntry(inviteToken); setSheet(null)
        }}><ArrowRight size={17} /> Test invite</a></div>
      </div>}
    </Modal>}
    {toast && !sheet && <div className="toast" role="status">{toast}<button aria-label="Dismiss message" onClick={() => setToast('')}><X size={17} /></button></div>}
  </>
}
