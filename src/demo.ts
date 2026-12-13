import { newGame, type Member, type State } from './game'

const players: Member[] = [
  { id: 'david', name: 'David', color: 'gold', status: 'approved', online: true },
  { id: 'mike', name: 'Mike', color: 'blue', status: 'approved', online: true },
  { id: 'scott', name: 'Scott', color: 'green', status: 'approved', online: true },
  { id: 'chris', name: 'Chris', color: 'plum', status: 'approved', online: true },
  { id: 'jordan', name: 'Jordan', color: 'rust', status: 'approved', online: true },
]

export function seed(): State {
  const now = Date.now()
  const game = newGame('nfl', players, now, ['Kansas City', 'Buffalo'])
  game.play = 4
  game.playOutcomes = { 1: ['Pass', 'First down'], 2: ['Run'], 3: ['Run'] }
  game.challenges = [
    { id: 'seed-1', author: 'david', prediction: 'First down', limit: 2, accepted: ['mike', 'scott'], expires: now, play: 1, status: 'resolved', correct: true },
    { id: 'seed-2', author: 'mike', prediction: 'Run', limit: 2, accepted: ['chris', 'jordan'], expires: now, play: 2, status: 'resolved', correct: true },
    { id: 'seed-3', author: 'scott', prediction: 'Pass', limit: 1, accepted: ['david'], expires: now, play: 3, status: 'resolved', correct: false },
    { id: 'seed-4', author: 'mike', prediction: 'First down', limit: 2, accepted: ['scott'], expires: now + 180_000, play: 4, status: 'open' },
  ]
  const previous = newGame('nfl', players, now - 172_800_000, ['Baltimore', 'Cincinnati'])
  previous.challenges = [{ ...game.challenges[0], id: 'prior-1', author: 'scott', accepted: ['david', 'jordan'] }]
  previous.playOutcomes = { 1: ['Pass', 'First down'] }
  return {
    members: players, game, history: [{ game: previous, ended: previous.started + 7_200_000 }], invites: [],
    notices: [{
      id: 'seed-notice', title: 'New challenge', message: 'Mike predicts a first down.',
      time: now, recipients: ['david', 'scott', 'chris', 'jordan'], read: [],
    }],
  }
}

const key = import.meta.env.MODE === 'private' ? 'barrivals.private.v1' : 'barrivals.demo.v1'
export function readDemo() {
  try {
    const saved = localStorage.getItem(key)
    if (saved) return JSON.parse(saved) as State
  } catch {
    // An unavailable store leaves the demo usable in this tab.
  }
  return null
}

export function saveDemo(state: State) {
  try {
    localStorage.setItem(key, JSON.stringify(state))
  } catch {
    // The current tab can continue with in-memory state.
  }
}

export function isDemoStorage(event: StorageEvent) {
  return event.key === key
}

export function loadDemo(): State {
  return readDemo() ?? (import.meta.env.MODE === 'private'
    ? { members: players, game: null, history: [], notices: [], invites: [] }
    : seed())
}
