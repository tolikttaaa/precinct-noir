import type { SpyRingView } from '../../protocol/generated'
import { SEAT_COLORS, seatColor } from '../seatColors'

const [RED, BLUE, YELLOW, GREEN, PURPLE, ORANGE, CYAN, PINK, OLIVE] = SEAT_COLORS

interface Family {
  /** The agency's own colour: its card's spine and ribbon. */
  readonly agency: string
  /** Its spies' notes, one colour each, in seat order within the agency. */
  readonly spies: readonly string[]
}

/**
 * In a team game the nine seat colours are dealt out by family, so partners look alike and rival agencies
 * apart: warm against cool (and green when there are three or four agencies).
 */
const FAMILIES: Readonly<Record<number, readonly Family[]>> = {
  2: [
    { agency: RED, spies: [RED, ORANGE, PINK, YELLOW] },
    { agency: BLUE, spies: [BLUE, CYAN, PURPLE, GREEN] },
  ],
  3: [
    { agency: RED, spies: [RED, ORANGE, PINK] },
    { agency: BLUE, spies: [BLUE, CYAN, PURPLE] },
    { agency: GREEN, spies: [GREEN, YELLOW, OLIVE] },
  ],
  4: [
    { agency: RED, spies: [RED, PINK] },
    { agency: BLUE, spies: [BLUE, PURPLE] },
    { agency: GREEN, spies: [GREEN, OLIVE] },
    { agency: ORANGE, spies: [ORANGE, YELLOW] },
  ],
}

/** The colour of agency [agency]: the colour of its family of notes. */
export function agencyColor(view: SpyRingView, agency: number): string {
  return (
    FAMILIES[view.sides.length]?.[agency]?.agency ?? seatColor(view.sides[agency]?.seats[0] ?? 0)
  )
}

/** The colour of a spy's note: their own seat's alone, one from their agency's family in a team. */
export function spyNoteColor(view: SpyRingView, seat: number): string {
  if (!view.teamPlay) return seatColor(seat)
  const agency = view.sides.findIndex((side) => side.seats.includes(seat))
  const spies = FAMILIES[view.sides.length]?.[agency]?.spies
  const n = view.sides[agency]?.seats.indexOf(seat) ?? -1
  return spies?.[n] ?? seatColor(seat)
}
