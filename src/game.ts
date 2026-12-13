export const predictions = [
  'Pass', 'Run', 'First down', 'Touchdown', 'Sack', 'Interception',
  'Fumble', 'Field goal', 'Punt', 'Incomplete pass',
] as const

export type Prediction = typeof predictions[number]
export type Member = { id: string; name: string; color: string; status: 'approved' | 'pending' | 'disabled'; online: boolean }
export type Challenge = {
  id: string; author: string; prediction: Prediction; limit: number; accepted: string[]
  expires: number; play: number; status: 'open' | 'locked' | 'resolved' | 'expired'
  correct?: boolean
}
export type Record = { wins: number; losses: number }
export type Correction = Record & { player: string; opponent?: string; reason: string }
export type Game = {
  id: string; kind: 'nfl' | 'trivia'; title: string; teams?: [string, string]
  started: number; participants: string[]; play: number; locked: boolean
  challenges: Challenge[]; corrections: Correction[]; rounds: Round[]
  outcomes?: Prediction[]
  playOutcomes?: { [play: number]: Prediction[] }
  demoSnap?: number
  demoSnapAtLock?: number
  liveGameId?: number
  liveResults?: { [play: number]: number }
}
export type Result = { game: Game; ended: number }
export type Notice = { id: string; title: string; message: string; time: number; recipients: string[]; read: string[] }
export type Invite = { token: string; created: number; usedBy?: string; revoked?: boolean }
export type State = { members: Member[]; game: Game | null; history: Result[]; notices: Notice[]; invites: Invite[] }
export type Round = { question: number; ends: number; answers: { player: string; choice: number }[]; closed: boolean }

export const owner = 'david'
export const questions = [
  { prompt: 'How many points is a safety worth in the NFL?', choices: ['1 point', '2 points', '3 points', '6 points'], answer: 1 },
  { prompt: 'Which planet has the shortest day?', choices: ['Mercury', 'Earth', 'Jupiter', 'Neptune'], answer: 2 },
  { prompt: 'What is the maximum break in standard snooker?', choices: ['120', '140', '147', '155'], answer: 2 },
  { prompt: 'Which country hosted the first modern Olympic Games?', choices: ['France', 'Greece', 'Italy', 'United Kingdom'], answer: 1 },
  { prompt: 'How many sides does a dodecagon have?', choices: ['8', '10', '12', '20'], answer: 2 },
]

export function approved(member: Member | undefined) {
  return member?.status === 'approved'
}

export function participant(state: State, player: string) {
  return approved(state.members.find(member => member.id === player)) && !!state.game?.participants.includes(player)
}

export const isAdmin = (player: string) => player === owner

export function createId() {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  return Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('')
}

export function newGame(kind: Game['kind'], members: Member[], now: number, teams?: [string, string]): Game {
  return {
    id: createId(), kind, title: kind === 'trivia' ? 'Bar Trivia' : teams!.join(' vs '),
    teams, started: now, participants: members.filter(approved).map(member => member.id),
    play: 1, locked: false, challenges: [], corrections: [], rounds: [],
  }
}

export function advanceClock(game: Game, now: number): Game {
  const expired = game.challenges.some(challenge => challenge.status === 'open' && challenge.expires <= now)
  const round = game.rounds.at(-1)
  const close = round && !round.closed && round.ends <= now
  if (!expired && !close) return game
  return {
    ...game,
    challenges: expired ? game.challenges.map(challenge => {
      if (challenge.status !== 'open' || challenge.expires > now) return challenge
      return { ...challenge, status: challenge.accepted.length ? 'locked' : 'expired' }
    }) : game.challenges,
    rounds: close ? [...game.rounds.slice(0, -1), { ...round, closed: true }] : game.rounds,
  }
}

export function acceptChallenge(game: Game, id: string, player: string, now: number): Game {
  const challenge = game.challenges.find(item => item.id === id)
  if (game.kind !== 'nfl' || game.locked || !game.participants.includes(player)
    || !challenge || challenge.status !== 'open' || challenge.play !== game.play
    || challenge.expires <= now || challenge.author === player
    || challenge.accepted.includes(player) || challenge.accepted.length >= challenge.limit) return game
  return { ...game, challenges: game.challenges.map(item => item === challenge
    ? { ...item, accepted: [...item.accepted, player] } : item) }
}

export function lockPlay(game: Game): Game {
  if (game.kind !== 'nfl' || game.locked) return game
  return {
    ...game, locked: true,
    demoSnapAtLock: game.demoSnap ?? 0,
    challenges: game.challenges.map(challenge => challenge.status === 'open'
      ? { ...challenge, status: challenge.accepted.length ? 'locked' : 'expired' } : challenge),
  }
}

export function confirmPlay(game: Game, outcomes: Prediction[], sourcePlay?: number): Game {
  if (game.kind !== 'nfl' || !game.locked) return game
  if (sourcePlay !== undefined && (!game.liveGameId || !Number.isSafeInteger(sourcePlay) || sourcePlay < 1
    || Object.values(game.liveResults ?? {}).includes(sourcePlay))) return game
  return {
    ...game, locked: false, play: game.play + 1, outcomes,
    playOutcomes: { ...game.playOutcomes, [game.play]: outcomes },
    ...(sourcePlay === undefined ? {} : { liveResults: { ...game.liveResults, [game.play]: sourcePlay } }),
    challenges: game.challenges.map(challenge => challenge.status === 'locked' && challenge.play === game.play
      ? { ...challenge, status: 'resolved', correct: outcomes.includes(challenge.prediction) } : challenge),
  }
}

export function startRound(game: Game, now: number): Game {
  const previous = game.rounds.at(-1)
  if (game.kind !== 'trivia' || (previous && !previous.closed) || game.rounds.length >= questions.length) return game
  return {
    ...game, rounds: [...game.rounds, { question: game.rounds.length, ends: now + 20_000, answers: [], closed: false }],
  }
}

export function answerRound(game: Game, player: string, choice: number, now: number): Game {
  const round = game.rounds.at(-1)
  if (!round || round.closed || round.ends <= now || !game.participants.includes(player)
    || !Number.isInteger(choice) || choice < 0 || choice >= questions[round.question].choices.length
    || round.answers.some(answer => answer.player === player)) return game
  const answers = [...round.answers, { player, choice }]
  return { ...game, rounds: [...game.rounds.slice(0, -1), { ...round, answers, closed: answers.length === game.participants.length }] }
}

export function score(game: Game, player: string, opponent?: string): Record {
  let wins = 0
  let losses = 0
  function add(won: boolean, count = 1) {
    if (won) wins += count
    else losses += count
  }
  for (const challenge of game.challenges) {
    if (challenge.status !== 'resolved') continue
    if (challenge.author === player) {
      add(!!challenge.correct, opponent ? Number(challenge.accepted.includes(opponent)) : challenge.accepted.length)
    } else if (challenge.accepted.includes(player) && (!opponent || opponent === challenge.author)) {
      add(!challenge.correct)
    }
  }
  for (const round of game.rounds) {
    if (!round.closed) continue
    const correct = questions[round.question].answer
    const response = round.answers.find(answer => answer.player === player)
    const won = response?.choice === correct
    if (!opponent) add(won)
    else {
      const opponentWon = round.answers.find(answer => answer.player === opponent)?.choice === correct
      if (won !== opponentWon) add(won)
    }
  }
  for (const adjustment of game.corrections) {
    if (adjustment.player === player && (!opponent || adjustment.opponent === opponent)) {
      wins += adjustment.wins
      losses += adjustment.losses
    }
    if (adjustment.opponent === player && (!opponent || adjustment.player === opponent)) {
      wins += adjustment.losses
      losses += adjustment.wins
    }
  }
  return { wins, losses }
}

export function winRate({ wins, losses }: Record) {
  return wins + losses ? wins / (wins + losses) : 0
}

export function standings(game: Game) {
  return game.participants.map(id => ({ id, ...score(game, id) })).sort((a, b) =>
    b.wins - a.wins || winRate(b) - winRate(a) || a.losses - b.losses)
}
