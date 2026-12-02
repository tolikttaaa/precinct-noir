import { describe, expect, it } from 'vitest'
import type { RoomState } from '../../net/roomSocket'
import type { SpyRingEvent } from '../../protocol/generated'
import { roomView, spyView, tile } from '../../test/fixtures'
import { around, lastInterrogation, readSpyMoves, sideOf, spyOf } from './spy'

const tiles = Array.from({ length: 25 }, (_, id) => tile(id))

describe('spyOf', () => {
  const game = { t: 'game' as const, round: 1, mode: 'spy_games', view: spyView(), legal: [] }
  const state = (patch: Partial<RoomState> = {}) =>
    ({
      events: [{ seq: 1, event: { t: 'nudged', seat: 0 } }],
      game,
      ...patch,
    }) as unknown as RoomState

  it('finds the running Spy Ring game of this round, with its events', () => {
    const spy = spyOf(state(), roomView({ status: 'in_game', round: 1 }))
    expect(spy?.view).toBe(game.view)
    expect(spy?.events).toEqual([{ t: 'nudged', seat: 0 }])
  })

  it('is nothing in the lobby, for another mode or an older round', () => {
    expect(spyOf(state(), roomView({ status: 'lobby', round: 1 }))).toBeUndefined()
    expect(
      spyOf(
        state({ game: { ...game, mode: 'killer_inspector' } }),
        roomView({ status: 'in_game', round: 1 }),
      ),
    ).toBeUndefined()
    expect(spyOf(state(), roomView({ status: 'finished', round: 2 }))).toBeUndefined()
    expect(
      spyOf(state({ game: undefined }), roomView({ status: 'in_game', round: 1 })),
    ).toBeUndefined()
  })
})

describe('readSpyMoves', () => {
  it('reads targets, shifts, collapses and the stop button from the legal options', () => {
    const moves = readSpyMoves([
      { t: 'shift', action: 'shift', moves: [{ line: { axis: 'row', index: 0 }, by: 1 }] },
      { t: 'collapse', action: 'collapse', options: [{ direction: 'rows', lines: [[1]] }] },
      { t: 'target', action: 'catch', targets: [6, 7] },
      { t: 'target', action: 'interrogate', targets: [12] },
      { t: 'target', action: 'kill', targets: [3] },
      { t: 'simple', action: 'stop_collapsing' },
      { t: 'simple', action: 'other' },
    ])
    expect(moves.targets.catch).toEqual(new Set([6, 7]))
    expect(moves.targets.interrogate).toEqual(new Set([12]))
    expect(moves.shifts).toHaveLength(1)
    expect(moves.collapse).toHaveLength(1)
    expect(moves.stop).toBe(true)
    expect(readSpyMoves([])).toEqual({ targets: {}, shifts: [], collapse: undefined, stop: false })
  })
})

describe('around', () => {
  it('is N[target]: the suspect and its neighbours, without wrapping', () => {
    expect(around(tiles, 5, 12)).toEqual(new Set([6, 7, 8, 11, 12, 13, 16, 17, 18]))
    expect(around(tiles, 5, 0)).toEqual(new Set([0, 1, 5, 6]))
    expect(around(tiles, 5, 24)).toEqual(new Set([18, 19, 23, 24]))
    expect(around(tiles, 5, 99)).toEqual(new Set())
  })
})

describe('sideOf and lastInterrogation', () => {
  it('finds a seat’s side', () => {
    const view = spyView({
      sides: [
        { seats: [0, 2], trophies: [] },
        { seats: [1, 3], trophies: [] },
      ],
    })
    expect(sideOf(view, 3)).toBe(1)
    expect(sideOf(view, 9)).toBe(-1)
  })

  it('is the newest interrogation until something other than a turn change or a nudge happens', () => {
    const asked: SpyRingEvent = { t: 'interrogated', seat: 0, target: 12, hands: [0, 2] }
    const turn: SpyRingEvent = { t: 'turn_started', seat: 1, turn: 4 }
    const nudge: SpyRingEvent = { t: 'nudged', seat: 1 }
    const shift: SpyRingEvent = { t: 'shifted', seat: 1, line: { axis: 'row', index: 0 }, by: 1 }
    expect(lastInterrogation([asked, turn, nudge])).toBe(asked)
    expect(lastInterrogation([asked, turn, shift])).toBeUndefined()
    expect(lastInterrogation([turn])).toBeUndefined()
  })
})
