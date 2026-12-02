import type { RoomState } from '../../net/roomSocket'
import type {
  Choice,
  CollapseOption,
  EventView,
  HitListEvent,
  HitListView,
  Line,
  Opt,
  PickOpt,
  RoomView,
} from '../../protocol/generated'

export const HIT_LIST = 'hitman_sleuth'

/** This device's view of a Hit List game, from the latest `game` message. */
export interface HitGame {
  readonly view: HitListView
  readonly legal: readonly Opt[]
  readonly events: readonly HitListEvent[]
}

/** The running (or just finished) Hit List game for this room, if that's what the server sent. */
export function hitOf(state: RoomState, room: RoomView): HitGame | undefined {
  const game = state.game
  if (room.status === 'lobby' || game?.mode !== HIT_LIST || game.round !== room.round) {
    return undefined
  }
  return {
    view: game.view as HitListView,
    legal: game.legal,
    events: state.events.map((e: EventView) => e.event as HitListEvent),
  }
}

export type HitTarget = 'kill' | 'expose'

/** The server's legal options, read the way the phone's controls need them. */
export interface HitMoves {
  readonly target?: { readonly action: HitTarget; readonly ids: ReadonlySet<number> }
  readonly shifts: readonly { readonly line: Line; readonly by: number }[]
  readonly collapse?: readonly CollapseOption[]
  /** One-tap actions: escape, exonerate, stop collapsing. */
  readonly simple: readonly string[]
  readonly pick?: PickOpt
}

export function readHitMoves(legal: readonly Opt[]): HitMoves {
  let target: HitMoves['target']
  let shifts: HitMoves['shifts'] = []
  let collapse: HitMoves['collapse']
  let pick: PickOpt | undefined
  const simple: string[] = []
  for (const opt of legal) {
    if (opt.t === 'target' && (opt.action === 'kill' || opt.action === 'expose')) {
      target = { action: opt.action, ids: new Set(opt.targets) }
    } else if (opt.t === 'shift') shifts = opt.moves
    else if (opt.t === 'collapse') collapse = opt.options
    else if (opt.t === 'simple') simple.push(opt.action)
    else if (opt.t === 'pick') pick = opt
  }
  return { target, shifts, collapse, simple, pick }
}

export const hitChoice = {
  target: (action: HitTarget, id: number): Choice => ({ t: 'target', action, target: id }),
}
