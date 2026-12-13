import assert from 'node:assert/strict'
import test from 'node:test'
import {
  acceptChallenge, advanceClock, answerRound, confirmPlay, lockPlay, newGame,
  score, standings, startRound, winRate,
} from '../src/game.ts'

const start = 1_000
const players = ['david', 'mike', 'scott', 'chris', 'jordan']
const members = players.map(id => ({ id, name: id, color: 'gold', status: 'approved', online: true }))

function nfl() {
  const game = newGame('nfl', members, start, ['Away', 'Home'])
  game.challenges = [{ id: 'first', prediction: 'First down', author: 'david', limit: 2, accepted: [],
    expires: start + 100, play: 1, status: 'open' }]
  return game
}

test('first two eligible players take the slots; repeats, the author and outsiders cannot join', () => {
  let game = nfl()
  assert.equal(acceptChallenge(game, 'first', 'david', start), game)
  assert.equal(acceptChallenge(game, 'first', 'outsider', start), game)
  game = acceptChallenge(game, 'first', 'mike', start)
  assert.equal(acceptChallenge(game, 'first', 'mike', start + 1), game)
  game = acceptChallenge(game, 'first', 'scott', start + 2)
  assert.equal(acceptChallenge(game, 'first', 'chris', start + 3), game)
  assert.deepEqual(game.challenges[0].accepted, ['mike', 'scott'])
})

test('expired and locked challenges stop accepting; matched expired challenges can still score', () => {
  const game = nfl()
  assert.equal(acceptChallenge(game, 'first', 'mike', start + 100), game)
  assert.equal(advanceClock(game, start + 100).challenges[0].status, 'expired')
  const matched = acceptChallenge(game, 'first', 'mike', start)
  assert.equal(advanceClock(matched, start + 100).challenges[0].status, 'locked')
  const locked = lockPlay(matched)
  assert.equal(acceptChallenge(locked, 'first', 'scott', start + 1), locked)
  assert.equal(lockPlay(game).challenges[0].status, 'expired')
  const resolved = confirmPlay(lockPlay(advanceClock(matched, start + 100)), ['First down'])
  assert.deepEqual(score(resolved, 'david'), { wins: 1, losses: 0 })
})

test('multiple outcomes score overlapping challenges independently with one result per opponent', () => {
  let game = nfl()
  game.challenges.push({ ...game.challenges[0], id: 'pass', prediction: 'Pass', author: 'chris', limit: 1 })
  game = acceptChallenge(game, 'first', 'mike', start)
  game = acceptChallenge(game, 'first', 'scott', start)
  game = acceptChallenge(game, 'pass', 'mike', start)
  assert.equal(confirmPlay(game, ['Pass', 'First down']), game)
  const final = confirmPlay(lockPlay(game), ['Pass', 'First down'])
  assert.deepEqual(score(final, 'david'), { wins: 2, losses: 0 })
  assert.deepEqual(score(final, 'mike'), { wins: 0, losses: 2 })
  assert.deepEqual(score(final, 'scott'), { wins: 0, losses: 1 })
  assert.deepEqual(score(final, 'chris'), { wins: 1, losses: 0 })
  assert.deepEqual(score(final, 'david', 'mike'), { wins: 1, losses: 0 })
  assert.deepEqual(score(final, 'mike', 'david'), { wins: 0, losses: 1 })
  assert.equal(final.play, 2)
  assert.equal(confirmPlay(final, ['Run']), final)
})

test('incorrect predictions invert the records and new games start at zero', () => {
  let game = acceptChallenge(nfl(), 'first', 'mike', start)
  game = acceptChallenge(game, 'first', 'scott', start)
  const final = confirmPlay(lockPlay(game), ['Run'])
  assert.deepEqual(score(final, 'david'), { wins: 0, losses: 2 })
  assert.deepEqual(score(final, 'mike'), { wins: 1, losses: 0 })
  assert.deepEqual(score(final, 'scott'), { wins: 1, losses: 0 })
  assert.equal(winRate(score(final, 'mike')), 1)
  assert.ok(standings(nfl()).every(row => !row.wins && !row.losses))
})

test('an opponent correction mirrors both overall and head-to-head totals', () => {
  const game = nfl()
  game.corrections.push({ player: 'david', opponent: 'mike', wins: 2, losses: 1, reason: 'Manual result' })
  assert.deepEqual(score(game, 'david'), { wins: 2, losses: 1 })
  assert.deepEqual(score(game, 'mike', 'david'), { wins: 1, losses: 2 })
  assert.deepEqual(score(game, 'david', 'scott'), { wins: 0, losses: 0 })
})

test('trivia locks answers and scores correct, wrong, and unanswered responses after timeout', () => {
  let game = startRound(newGame('trivia', members, start), start)
  game = answerRound(game, 'david', 1, start + 1)
  assert.equal(answerRound(game, 'david', 0, start + 2), game)
  game = answerRound(game, 'mike', 0, start + 2)
  assert.deepEqual(score(game, 'david'), { wins: 0, losses: 0 })
  assert.equal(answerRound(game, 'scott', 1, start + 20_000), game)
  game = advanceClock(game, start + 20_000)
  assert.deepEqual(score(game, 'david'), { wins: 1, losses: 0 })
  assert.deepEqual(score(game, 'mike'), { wins: 0, losses: 1 })
  assert.deepEqual(score(game, 'scott'), { wins: 0, losses: 1 })
  assert.deepEqual(score(game, 'david', 'mike'), { wins: 1, losses: 0 })
  assert.equal(startRound(game, start + 20_001).rounds.length, 2)
})

test('trivia closes early when all participating players answer', () => {
  let game = startRound(newGame('trivia', members, start), start)
  for (const id of players) game = answerRound(game, id, 1, start)
  assert.equal(game.rounds[0].closed, true)
  assert.deepEqual(score(game, 'david'), { wins: 1, losses: 0 })
  assert.deepEqual(score(game, 'david', 'mike'), { wins: 0, losses: 0 })
})
