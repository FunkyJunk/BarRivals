import type { Prediction } from './game'
import type { BroadcastSnapshot } from '../supabase/functions/nfl-live/nflmeta'

type DemoFrame = {
  score: [number, number]
  quarter: number
  clock: string
  possession: 0 | 1
  down: number
  distance: number
  yardsToGoal: number
  description: string
  outcomes: Prediction[]
}

export const demoFrames: DemoFrame[] = [
  { score: [17, 14], quarter: 3, clock: '6:42', possession: 0, down: 2, distance: 7, yardsToGoal: 58,
    description: 'A three-yard run brings up second down.', outcomes: ['Run'] },
  { score: [17, 14], quarter: 3, clock: '6:15', possession: 0, down: 1, distance: 10, yardsToGoal: 44,
    description: 'A 14-yard completion moves the chains.', outcomes: ['Pass', 'First down'] },
  { score: [17, 14], quarter: 3, clock: '5:51', possession: 0, down: 2, distance: 10, yardsToGoal: 44,
    description: 'The quarterback misses the receiver down the right sideline.', outcomes: ['Pass', 'Incomplete pass'] },
  { score: [17, 14], quarter: 3, clock: '5:41', possession: 0, down: 3, distance: 16, yardsToGoal: 50,
    description: 'A sack for a six-yard loss brings up third and long.', outcomes: ['Sack'] },
  { score: [17, 14], quarter: 3, clock: '5:08', possession: 0, down: 1, distance: 10, yardsToGoal: 24,
    description: 'A 26-yard pass converts on third down.', outcomes: ['Pass', 'First down'] },
  { score: [17, 14], quarter: 3, clock: '4:38', possession: 0, down: 2, distance: 4, yardsToGoal: 18,
    description: 'The running back picks up six yards off tackle.', outcomes: ['Run'] },
  { score: [23, 14], quarter: 3, clock: '4:03', possession: 0, down: 1, distance: 2, yardsToGoal: 2,
    description: 'An 18-yard pass scores a touchdown. The try is next.', outcomes: ['Pass', 'Touchdown'] },
  { score: [24, 14], quarter: 3, clock: '3:54', possession: 1, down: 1, distance: 10, yardsToGoal: 75,
    description: 'After the extra point, the receiving team starts at its own 25.', outcomes: [] },
]

export function demoBroadcast(index: number, teams: [string, string]): BroadcastSnapshot {
  const frame = demoFrames[Math.min(index, demoFrames.length - 1)] ?? demoFrames[0]
  return { ...frame, teams, phase: 'in', status: 'Simulated broadcast', observedAt: null, stale: false }
}

export function fieldPosition(possession: 0 | 1, yardsToGoal: number, distance: number | null) {
  const ball = possession === 0 ? 100 - yardsToGoal : yardsToGoal
  const line = distance === null ? null : Math.min(yardsToGoal, distance)
  return { ball, line: line === null ? null : ball + (possession === 0 ? line : -line) }
}
