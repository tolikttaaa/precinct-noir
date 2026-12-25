import type {
  Choice,
  CollapseOption,
  EventView,
  Line,
  Opt,
  RoomView,
  SpyRingEvent,
  SpyRingView,
  TileView,
} from '../../protocol/generated'
import type { RoomState } from '../../net/roomSocket'

export const SPY_RING = 'spy_games'

/** This device's view of a Spy Ring game, from the latest `game` message. */
export interface SpyGame {
  readonly view: SpyRingView
  readonly legal: readonly Opt[]
  readonly events: readonly SpyRingEvent[]
}

/** The running (or just finished) Spy Ring game for this room, if that's what the server sent. */
export function spyOf(state: RoomState, room: RoomView): SpyGame | undefined {
  const game = state.game
  if (room.status === 'lobby' || game?.mode !== SPY_RING || game.round !== room.round) {
    return undefined
  }
  return {
    view: game.view as SpyRingView,
    legal: game.legal,
    events: state.events.map((e: EventView) => e.event as SpyRingEvent),
  }
}

export type TargetAction = 'catch' | 'interrogate'

/** The server's legal options, read the way the phone's controls need them. */
export interface SpyMoves {
  readonly targets: Readonly<Partial<Record<TargetAction, ReadonlySet<number>>>>
  readonly shifts: readonly { readonly line: Line; readonly by: number }[]
  readonly collapse?: readonly CollapseOption[]
  readonly stop: boolean
}

export function readSpyMoves(legal: readonly Opt[]): SpyMoves {
  const targets: Partial<Record<TargetAction, ReadonlySet<number>>> = {}
  let shifts: SpyMoves['shifts'] = []
  let collapse: SpyMoves['collapse']
  let stop = false
  for (const opt of legal) {
    if (opt.t === 'target' && (opt.action === 'catch' || opt.action === 'interrogate')) {
      targets[opt.action] = new Set(opt.targets)
    } else if (opt.t === 'shift') shifts = opt.moves
    else if (opt.t === 'collapse') collapse = opt.options
    else if (opt.t === 'simple' && opt.action === 'stop_collapsing') stop = true
  }
  return { targets, shifts, collapse, stop }
}

export const spyChoice = {
  target: (action: TargetAction, id: number): Choice => ({ t: 'target', action, target: id }),
}

/**
 * Agencies, in the order the server lists them: each has a colour (its family of seat colours, see
 * `colors.ts`) and a code name (`spy.agency.N`). There are at most four (8 spies in pairs).
 */
export const AGENCIES = 4

/** The agency (side index) a seat plays for. */
export function sideOf(view: SpyRingView, seat: number): number {
  return view.sides.findIndex((side) => side.seats.includes(seat))
}

/**
 * `N[target]`: the suspect and the up to eight around it, as the board stands. These are the tiles whose
 * spies raise a hand when [target] is interrogated.
 */
export function around(tiles: readonly TileView[], cols: number, target: number): Set<number> {
  const at = tiles.findIndex((tile) => tile.id === target)
  const out = new Set<number>()
  if (at < 0) return out
  const rows = tiles.length / cols
  const r = Math.floor(at / cols)
  const c = at % cols
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      const rr = r + dr
      const cc = c + dc
      if (rr >= 0 && rr < rows && cc >= 0 && cc < cols) out.add(tiles[rr * cols + cc].id)
    }
  }
  return out
}

/** The newest interrogation, if nothing but turn changes and nudges has happened since. */
export function lastInterrogation(
  events: readonly SpyRingEvent[],
): Extract<SpyRingEvent, { t: 'interrogated' }> | undefined {
  for (let i = events.length - 1; i >= 0; i--) {
    const event = events[i]
    if (event.t === 'interrogated') return event
    if (event.t !== 'turn_started' && event.t !== 'nudged') return undefined
  }
  return undefined
}
