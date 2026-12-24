import { describe, expect, it } from 'vitest'
import { tiltOf } from './tilt'

const roster = Array.from({ length: 60 }, (_, id) => id)

describe('tiltOf', () => {
  it('stays within one full lean either way', () => {
    for (const id of roster) {
      expect(tiltOf(id)).toBeGreaterThanOrEqual(-1)
      expect(tiltOf(id)).toBeLessThanOrEqual(1)
    }
  })

  it('gives a suspect the same lean every time', () => {
    for (const id of roster) expect(tiltOf(id)).toBe(tiltOf(id))
  })

  it('leans cards both ways, and neighbours on the roster differently', () => {
    const tilts = roster.map(tiltOf)
    expect(tilts.filter((t) => t < 0).length).toBeGreaterThan(20)
    expect(tilts.filter((t) => t > 0).length).toBeGreaterThan(20)
    for (let id = 1; id < roster.length; id++) {
      expect(Math.abs(tilts[id] - tilts[id - 1])).toBeGreaterThan(0.05)
    }
  })
})
