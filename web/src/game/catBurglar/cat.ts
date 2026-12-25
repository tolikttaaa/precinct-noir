import type { RoomState } from '../../net/roomSocket'
import type {
  CatBurglarEvent,
  CatBurglarView,
  Choice,
  EventView,
  Line,
  Opt,
  PickOpt,
  RoomView,
} from '../../protocol/generated'

export const CAT_BURGLAR = 'master_thief'

/** This device's view of a Cat Burglar game, from the latest `game` message. */
export interface CatGame {
  readonly view: CatBurglarView
  readonly legal: readonly Opt[]
  readonly events: readonly CatBurglarEvent[]
}

/** The running (or just finished) Cat Burglar game for this room, if that's what the server sent. */
export function catOf(state: RoomState, room: RoomView): CatGame | undefined {
  const game = state.game
  if (room.status === 'lobby' || game?.mode !== CAT_BURGLAR || game.round !== room.round) {
    return undefined
  }
  return {
    view: game.view as CatBurglarView,
    legal: game.legal,
    events: state.events.map((e: EventView) => e.event as CatBurglarEvent),
  }
}

export type CatTarget = 'steal' | 'accuse' | 'grab'

/** The server's legal options, read the way the phone's controls need them. */
export interface CatMoves {
  readonly target?: { readonly action: CatTarget; readonly ids: ReadonlySet<number> }
  readonly shifts: readonly { readonly line: Line; readonly by: number }[]
  /** One-tap actions: swearing in. */
  readonly simple: readonly string[]
  /** A quick disguise, offered during the Thief's turn. */
  readonly disguise?: PickOpt
  /** A decision of its own: the first identity, the plainclothes officer, the officer to dismiss. */
  readonly pick?: PickOpt
}

export function readCatMoves(legal: readonly Opt[]): CatMoves {
  let target: CatMoves['target']
  let shifts: CatMoves['shifts'] = []
  let disguise: PickOpt | undefined
  let pick: PickOpt | undefined
  const simple: string[] = []
  for (const opt of legal) {
    if (opt.t === 'target') {
      target = { action: opt.action as CatTarget, ids: new Set(opt.targets) }
    } else if (opt.t === 'shift') shifts = opt.moves
    else if (opt.t === 'simple') simple.push(opt.action)
    else if (opt.t === 'pick') {
      if (opt.action === 'disguise') disguise = opt
      else pick = opt
    }
  }
  return { target, shifts, simple, disguise, pick }
}

export const catChoice = {
  target: (action: CatTarget, id: number): Choice => ({ t: 'target', action, target: id }),
}
