import { describe, expect, it } from 'vitest'
import { SEAT_COLORS, seatColor } from '../seatColors'
import { spyView } from '../../test/fixtures'
import { agencyColor, spyNoteColor } from './colors'

const [RED, BLUE, YELLOW, GREEN, PURPLE, ORANGE, CYAN, PINK, OLIVE] = SEAT_COLORS

/** A team game with agencies of the given seats. */
const teams = (...sides: number[][]) =>
  spyView({ teamPlay: true, sides: sides.map((seats) => ({ seats, trophies: [] })) })

describe('spy colours', () => {
  it('gives a lone spy their own seat’s colour', () => {
    expect(spyNoteColor(spyView(), 2)).toBe(seatColor(2))
  })

  it('deals the seat colours out by family: warm, cool and green', () => {
    const three = teams([0, 3, 6], [1, 4, 7], [2, 5, 8])
    expect([0, 3, 6, 1, 4, 7, 2, 5, 8].map((seat) => spyNoteColor(three, seat))).toEqual([
      RED,
      ORANGE,
      PINK,
      BLUE,
      CYAN,
      PURPLE,
      GREEN,
      YELLOW,
      OLIVE,
    ])
    expect([0, 1, 2].map((agency) => agencyColor(three, agency))).toEqual([RED, BLUE, GREEN])

    const two = teams([0, 2, 4, 6], [1, 3, 5, 7])
    expect([0, 2, 4, 6].map((seat) => spyNoteColor(two, seat))).toEqual([RED, ORANGE, PINK, YELLOW])
    expect([1, 3, 5, 7].map((seat) => spyNoteColor(two, seat))).toEqual([BLUE, CYAN, PURPLE, GREEN])

    const four = teams([0, 4], [1, 5], [2, 6], [3, 7])
    expect([0, 4, 1, 5, 2, 6, 3, 7].map((seat) => spyNoteColor(four, seat))).toEqual([
      RED,
      PINK,
      BLUE,
      PURPLE,
      GREEN,
      OLIVE,
      ORANGE,
      YELLOW,
    ])
    expect(agencyColor(four, 3)).toBe(ORANGE)
  })

  it('falls back to seat colours outside the families', () => {
    const odd = teams([0, 1, 2, 3, 4], [5, 6, 7, 8, 9])
    expect(spyNoteColor(odd, 9)).toBe(seatColor(9))
    expect(spyNoteColor(odd, 12)).toBe(seatColor(12))
    const one = teams([3, 4])
    expect(agencyColor(one, 0)).toBe(seatColor(3))
    expect(agencyColor(one, 2)).toBe(seatColor(0))
    expect(spyNoteColor(one, 4)).toBe(seatColor(4))
  })
})
