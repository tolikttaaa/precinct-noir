import i18next from 'i18next'
import { describe, expect, it } from 'vitest'
import { catView, member, duelView, hitView, roomView, spyView } from '../../test/fixtures'
import {
  duelXray,
  catXray,
  hitXray,
  huntDots,
  hunts,
  identityTags,
  privateLines,
  spyXray,
  type Xray,
} from './xray'

const t = i18next.t.bind(i18next)
const room = roomView({ members: [] })

describe('xray', () => {
  it('has nothing to show for a view that came without one (any viewer but an observer)', () => {
    expect(duelXray(t, room, duelView())).toBeUndefined()
    expect(spyXray(t, room, spyView())).toBeUndefined()
    expect(hitXray(t, room, hitView())).toBeUndefined()
    expect(catXray(t, room, catView())).toBeUndefined()
  })

  it('marks a seat whose player has left, and leaves spies without an agency alone', () => {
    const xray = spyXray(
      t,
      room,
      spyView({ xray: { identities: [4, 5, 6], deck: [], hunches: [] } }),
    )!
    expect(xray.seats.map((s) => [s.name, s.role, s.identity])).toEqual([
      ['?', undefined, 4],
      ['?', undefined, 5],
      ['?', undefined, 6],
    ])
    const tags = identityTags(xray, (seat) => `c${seat}`)
    expect([...tags.keys()]).toEqual([4, 5, 6])
    expect(tags.get(4)).toEqual({ name: xray.seats[0].name, color: 'c0' })
  })

  it('keeps only tagged events that make a line', () => {
    const lines = privateLines(
      t,
      room,
      [
        { seq: 1, event: { t: 'a' } },
        { seq: 2, event: { t: 'b' }, to: 0 },
        { seq: 3, event: { t: 'c' }, to: 1 },
      ],
      (event) => ((event as { t: string }).t === 'b' ? null : 'line'),
    )
    expect(lines).toEqual([{ seq: 3, to: '?', text: 'line' }])
  })

  describe('hunts', () => {
    // Two agencies: seats 0 and 2 against 1 and 3.
    const agencies: Xray = {
      seats: [0, 1, 2, 3].map((seat) => ({ seat, name: `P${seat}`, role: seat % 2 ? 'B' : 'A' })),
      deck: [],
      hunches: [
        { knower: 1, target: 0, suspects: [1, 2] },
        { knower: 3, target: 0, suspects: [2, 3] },
        { knower: 2, target: 0, suspects: [9] },
        { knower: 0, target: 1, suspects: [4] },
      ],
    }

    it('with the whole truth, merges what every rival can’t rule out, and leaves partners out', () => {
      const list = hunts(agencies)
      expect(list.map((h) => [h.seat, [...h.suspects].sort()])).toEqual([
        [0, [1, 2, 3]],
        [1, [4]],
      ])
      expect(list[0].color).not.toBe(list[1].color)
      // Given the notes' colours (a team game's), the dots and the key wear the same.
      expect(hunts(agencies, undefined, (seat) => `note-${seat}`).map((h) => h.color)).toEqual([
        'note-0',
        'note-1',
      ])
    })

    it('through one player’s eyes, shows only their own hunches, about everyone else', () => {
      expect(hunts(agencies, 2).map((h) => [h.seat, [...h.suspects]])).toEqual([[0, [9]]])
      expect(hunts(agencies, 3).map((h) => h.seat)).toEqual([0])
    })

    it('counts every player as a rival without agencies, and puts every hunted player’s dot on their cards', () => {
      const free: Xray = {
        seats: [0, 1, 2].map((seat) => ({ seat, name: `P${seat}` })),
        deck: [],
        hunches: [
          { knower: 1, target: 0, suspects: [5] },
          { knower: 2, target: 1, suspects: [5, 6] },
        ],
      }
      const dots = huntDots(hunts(free))
      expect(dots.get(5)!.map((d) => d.name)).toEqual(['P0', 'P1'])
      expect(dots.get(6)!.map((d) => d.name)).toEqual(['P1'])
    })
  })

  it('through one player’s eyes, keeps only what they were told, alone or with their agency', () => {
    const events = [
      { seq: 1, event: { t: 'your_identity', card: 4 }, to: 0 },
      { seq: 2, event: { t: 'your_identity', card: 5 }, to: 1 },
      { seq: 3, event: { t: 'partners', seats: [0, 2] }, team: 0 },
      { seq: 4, event: { t: 'partners', seats: [1, 3] }, team: 1 },
    ]
    const seqs = (only: { seat: number; team?: number }) =>
      privateLines(t, room, events, () => 'line', only).map((l) => l.seq)
    expect(seqs({ seat: 0, team: 0 })).toEqual([3, 1])
    expect(seqs({ seat: 1 })).toEqual([2])
  })
})

describe('catXray', () => {
  it('names the sides and their secrets', () => {
    const xray = catXray(
      t,
      roomView({ members: [member(1, 'Ann'), member(2, 'Bob')], seats: [1, 2] }),
      catView({
        xray: {
          seats: [
            { seat: 0, role: 'thief', identity: 12, hand: [6, 18] },
            { seat: 1, role: 'chief', identity: 2, hand: [] },
          ],
          deck: [9],
          hunches: [],
        },
      }),
    )!
    expect(xray.seats.map((s) => [s.name, s.role, s.tone, s.identity])).toEqual([
      ['Ann', 'Cat burglar', 'red', 12],
      ['Bob', 'Police chief', 'blue', 2],
    ])
    expect(xray.deck).toEqual([9])
  })
})
