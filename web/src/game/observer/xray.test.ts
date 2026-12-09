import i18next from 'i18next'
import { describe, expect, it } from 'vitest'
import { duelView, hitView, roomView, spyView } from '../../test/fixtures'
import { duelXray, hitXray, identityTags, privateLines, spyXray } from './xray'

const t = i18next.t.bind(i18next)
const room = roomView({ members: [] })

describe('xray', () => {
  it('has nothing to show for a view that came without one (any viewer but an observer)', () => {
    expect(duelXray(t, room, duelView())).toBeUndefined()
    expect(spyXray(t, room, spyView())).toBeUndefined()
    expect(hitXray(t, room, hitView())).toBeUndefined()
  })

  it('marks a seat whose player has left, and leaves spies without an agency alone', () => {
    const xray = spyXray(t, room, spyView({ xray: { identities: [4, 5, 6], deck: [] } }))!
    expect(xray.seats.map((s) => [s.name, s.role, s.identity])).toEqual([
      ['?', undefined, 4],
      ['?', undefined, 5],
      ['?', undefined, 6],
    ])
    expect([...identityTags(xray).keys()]).toEqual([4, 5, 6])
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
})
