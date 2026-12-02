import { describe, expect, it } from 'vitest'
import type { RoomState } from '../../net/roomSocket'
import { hitView, roomView } from '../../test/fixtures'
import { hitChoice, hitOf, readHitMoves } from './hit'

describe('hitOf', () => {
  const game = { t: 'game' as const, round: 1, mode: 'hitman_sleuth', view: hitView(), legal: [] }
  const state = (patch: Partial<RoomState> = {}) =>
    ({
      events: [{ seq: 1, event: { t: 'nudged', seat: 0 } }],
      game,
      ...patch,
    }) as unknown as RoomState

  it('finds the running Hit List game of this round, with its events', () => {
    const hit = hitOf(state(), roomView({ status: 'in_game', round: 1 }))
    expect(hit?.view).toBe(game.view)
    expect(hit?.events).toEqual([{ t: 'nudged', seat: 0 }])
  })

  it('is nothing in the lobby, for another mode or an older round', () => {
    expect(hitOf(state(), roomView({ status: 'lobby', round: 1 }))).toBeUndefined()
    expect(
      hitOf(
        state({ game: { ...game, mode: 'spy_games' } }),
        roomView({ status: 'in_game', round: 1 }),
      ),
    ).toBeUndefined()
    expect(hitOf(state(), roomView({ status: 'finished', round: 2 }))).toBeUndefined()
  })
})

describe('readHitMoves', () => {
  it('reads the target, shifts, collapses, one-tap actions and picks', () => {
    const moves = readHitMoves([
      { t: 'shift', action: 'shift', moves: [{ line: { axis: 'row', index: 0 }, by: 1 }] },
      { t: 'collapse', action: 'collapse', options: [{ direction: 'rows', lines: [[1]] }] },
      { t: 'target', action: 'expose', targets: [6, 7] },
      { t: 'target', action: 'catch', targets: [3] },
      { t: 'simple', action: 'exonerate' },
      { t: 'pick', action: 'return_card', cards: [22, 23], min: 1, max: 1 },
    ])
    expect(moves.target).toEqual({ action: 'expose', ids: new Set([6, 7]) })
    expect(moves.shifts).toHaveLength(1)
    expect(moves.collapse).toHaveLength(1)
    expect(moves.simple).toEqual(['exonerate'])
    expect(moves.pick?.action).toBe('return_card')
    expect(readHitMoves([])).toEqual({
      target: undefined,
      shifts: [],
      collapse: undefined,
      simple: [],
      pick: undefined,
    })
    expect(hitChoice.target('kill', 7)).toEqual({ t: 'target', action: 'kill', target: 7 })
  })
})
