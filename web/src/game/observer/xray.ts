import type { TFunction } from 'i18next'
import type {
  EventView,
  HitListView,
  RoomView,
  ShadowDuelView,
  SpyRingView,
} from '../../protocol/generated'
import { seatName } from '../shadowDuel/moves'
import { sideOf } from '../spyRing/spy'
import { agencyName } from '../spyRing/text'

/** One player as only an observer sees them. */
export interface XraySeat {
  readonly seat: number
  readonly name: string
  /** Their side, already in words ("Killer", "Agency Raven"), when the mode has sides. */
  readonly role?: string
  readonly tone?: 'red' | 'blue'
  /** Who they're hiding as; absent until they've chosen. */
  readonly identity?: number
  /** Their cards, when the mode deals any. */
  readonly hand?: readonly number[]
}

/** Every secret of a game, the same shape whatever the mode. */
export interface Xray {
  readonly seats: readonly XraySeat[]
  /** The Hit List's face-down names, next one first. */
  readonly hitList?: readonly number[]
  /** The deck, top card first. */
  readonly deck: readonly number[]
}

export function duelXray(t: TFunction, room: RoomView, view: ShadowDuelView): Xray | undefined {
  const xray = view.xray
  if (!xray) return undefined
  return {
    seats: xray.seats.map((s) => ({
      seat: s.seat,
      name: seatName(room, s.seat),
      role: t(`duel.role.${s.role}`),
      tone: s.role === 'killer' ? 'red' : 'blue',
      identity: s.identity,
      hand: s.hand,
    })),
    deck: xray.deck,
  }
}

export function spyXray(t: TFunction, room: RoomView, view: SpyRingView): Xray | undefined {
  const xray = view.xray
  if (!xray) return undefined
  return {
    seats: xray.identities.map((identity, seat) => ({
      seat,
      name: seatName(room, seat),
      role: view.teamPlay ? agencyName(t, sideOf(view, seat)) : undefined,
      identity,
    })),
    deck: xray.deck,
  }
}

export function hitXray(t: TFunction, room: RoomView, view: HitListView): Xray | undefined {
  const xray = view.xray
  if (!xray) return undefined
  return {
    seats: xray.seats.map((s) => ({
      seat: s.seat,
      name: seatName(room, s.seat),
      role: t(`hit.role.${s.role}`),
      tone: s.role === 'hitman' ? 'red' : 'blue',
      identity: s.identity,
      hand: s.hand,
    })),
    hitList: xray.hitList,
    deck: xray.deck,
  }
}

/** Name tags for the board: which suspect each player is hiding as. */
export function identityTags(xray: Xray): Map<number, string> {
  const tags = new Map<number, string>()
  for (const seat of xray.seats) {
    if (seat.identity !== undefined) tags.set(seat.identity, seat.name)
  }
  return tags
}

/** A line of the case log that only some saw, and who that was. */
export interface PrivateLine {
  readonly seq: number
  readonly to: string
  readonly text: string
}

/**
 * The private part of the case log, newest first: every event the server tagged as meant for one seat or
 * one team, written with [line] (the mode's own case-log wording, which speaks to the player as "you").
 */
export function privateLines(
  t: TFunction,
  room: RoomView,
  events: readonly EventView[],
  line: (event: EventView['event']) => string | null,
): PrivateLine[] {
  const lines: PrivateLine[] = []
  for (let i = events.length - 1; i >= 0; i--) {
    const { seq, event, to, team } = events[i]
    if (to === undefined && team === undefined) continue
    const text = line(event)
    if (text === null) continue
    lines.push({ seq, to: to !== undefined ? seatName(room, to) : agencyName(t, team!), text })
  }
  return lines
}
