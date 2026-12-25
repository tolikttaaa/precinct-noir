import type { TFunction } from 'i18next'
import type {
  CatBurglarView,
  EventView,
  HitListView,
  Hunch,
  RoomView,
  ShadowDuelView,
  SpyRingView,
} from '../../protocol/generated'
import { seatName } from '../shadowDuel/moves'
import { sideOf } from '../spyRing/spy'
import { agencyName } from '../spyRing/text'
import { seatColor } from '../seatColors'
import type { BoardTag } from '../Board'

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
  /** For each player and each other player, the suspects the first can't yet rule out as the second. */
  readonly hunches: readonly Hunch[]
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
    hunches: xray.hunches,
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
    hunches: xray.hunches,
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
    hunches: xray.hunches,
  }
}

export function catXray(t: TFunction, room: RoomView, view: CatBurglarView): Xray | undefined {
  const xray = view.xray
  if (!xray) return undefined
  return {
    seats: xray.seats.map((s) => ({
      seat: s.seat,
      name: seatName(room, s.seat),
      role: t(`cat.role.${s.role}`),
      tone: s.role === 'thief' ? 'red' : 'blue',
      identity: s.identity,
      hand: s.hand,
    })),
    deck: xray.deck,
    hunches: xray.hunches,
  }
}

/** Name tags for the board: which suspect each player (or only [only]) is hiding as, in their note's colour. */
export function identityTags(
  xray: Xray,
  color: (seat: number) => string,
  only?: XraySeat,
): Map<number, BoardTag> {
  const tags = new Map<number, BoardTag>()
  for (const seat of only ? [only] : xray.seats) {
    if (seat.identity !== undefined)
      tags.set(seat.identity, { name: seat.name, color: color(seat.seat) })
  }
  return tags
}

/** One colour per seat, for the dots on the board and the key beside it. Told apart by name too, never by colour alone. */
export { SEAT_COLORS } from '../seatColors'

/** Where one hidden player could be, as the chosen eyes see it. */
export interface Hunt {
  readonly seat: number
  readonly name: string
  readonly color: string
  readonly suspects: ReadonlySet<number>
}

/**
 * Where each player could be. Through one player's eyes ([lens] is their seat): where they think each other
 * player could be. With the whole truth ([lens] undefined): for each player, every suspect at least one rival
 * still can't rule out (partners in an agency don't count as rivals). Each wears [color], their note's.
 */
export function hunts(
  xray: Xray,
  lens?: number,
  color: (seat: number) => string = seatColor,
): Hunt[] {
  const sideOf = (seat: number) => xray.seats.find((s) => s.seat === seat)?.role
  const result: Hunt[] = []
  for (const target of xray.seats) {
    if (target.seat === lens) continue
    const about = xray.hunches.filter(
      (h) =>
        h.target === target.seat &&
        (lens === undefined
          ? sideOf(h.knower) === undefined || sideOf(h.knower) !== target.role
          : h.knower === lens),
    )
    if (about.length === 0) continue
    result.push({
      seat: target.seat,
      name: target.name,
      color: color(target.seat),
      suspects: new Set(about.flatMap((h) => h.suspects)),
    })
  }
  return result
}

/** The board's dots: per suspect, every hunted player who could be hiding there. */
export function huntDots(
  list: readonly Hunt[],
): Map<number, { seat: number; name: string; color: string }[]> {
  const dots = new Map<number, { seat: number; name: string; color: string }[]>()
  for (const hunt of list) {
    for (const id of hunt.suspects) {
      const here = dots.get(id) ?? []
      here.push({ seat: hunt.seat, name: hunt.name, color: hunt.color })
      dots.set(id, here)
    }
  }
  return dots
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
  /** Only what this player was told: lines for their seat, or for their [team]. */
  only?: { readonly seat: number; readonly team?: number },
): PrivateLine[] {
  const lines: PrivateLine[] = []
  for (let i = events.length - 1; i >= 0; i--) {
    const { seq, event, to, team } = events[i]
    if (to === undefined && team === undefined) continue
    if (only && to !== only.seat && (team === undefined || team !== only.team)) continue
    const text = line(event)
    if (text === null) continue
    lines.push({ seq, to: to !== undefined ? seatName(room, to) : agencyName(t, team!), text })
  }
  return lines
}
