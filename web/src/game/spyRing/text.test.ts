import i18next from 'i18next'
import { beforeAll, describe, expect, it } from 'vitest'
import type { SpyRingEvent } from '../../protocol/generated'
import { roomView, spyView } from '../../test/fixtures'
import {
  agencyName,
  spyCaseLog,
  spyLogLine,
  spyPromptText,
  spyWinner,
  spyYourPromptText,
} from './text'

const room = roomView({
  status: 'in_game',
  round: 1,
  members: [
    { id: 1, name: 'Ann', connected: true },
    { id: 2, name: 'Bob', connected: true },
    { id: 3, name: 'Cy', connected: true },
    { id: 4, name: 'Di', connected: true },
  ],
  seats: [1, 2, 3, 4],
})

describe('Spy Ring texts', () => {
  let t: typeof i18next.t
  beforeAll(async () => {
    await i18next.changeLanguage('en')
    t = i18next.t.bind(i18next)
  })
  const line = (event: SpyRingEvent) => spyLogLine(t, 'en', room, event)

  it('writes a case-log line for every public event', () => {
    expect(
      line({ t: 'game_started', sides: [[0], [1], [2]], order: [0, 1, 2], trophiesToWin: 4 }),
    ).toBe('Every spy for themselves. First to 4 trophies wins.')
    expect(
      line({
        t: 'game_started',
        sides: [
          [0, 2],
          [1, 3],
        ],
        order: [0, 1, 2, 3],
        trophiesToWin: 3,
      }),
    ).toBe('2 agencies. First to 3 trophies wins.')
    expect(line({ t: 'shifted', seat: 1, line: { axis: 'col', index: 2 }, by: -1 })).toBe(
      'Bob shifted column 3 up.',
    )
    expect(line({ t: 'collapsed', seat: 0, direction: 'rows', removed: [0, 6] })).toBe(
      'Ann closed up the city. Removed: Ada, Dorothy.',
    )
    expect(line({ t: 'caught', seat: 0, target: 13, caught: 2, trophies: 1, passedOver: [] })).toBe(
      'Ann caught Gus: it was Cy! Cy slips into a new identity.',
    )
    expect(
      line({ t: 'caught', seat: 0, target: 12, caught: 2, trophies: 1, passedOver: [3, 4] }),
    ).toBe(
      'Ann caught Gloria: it was Cy! Cy slips into a new identity. Passed over, no longer alive: Bruno, Cora.',
    )
    expect(line({ t: 'nobody', seat: 1, target: 7 })).toBe(
      'Bob tried to catch Duke. Nobody answered.',
    )
    expect(line({ t: 'interrogated', seat: 0, target: 12, hands: [0, 3] })).toBe(
      'Ann interrogated Gloria. Hands up: Ann, Di.',
    )
    expect(line({ t: 'interrogated', seat: 0, target: 12, hands: [] })).toBe(
      'Ann interrogated Gloria. Hands up: no one.',
    )
    expect(line({ t: 'your_identity', card: 12 })).toBe('You are Gloria.')
    expect(line({ t: 'partner_identity', seat: 2, card: 6 })).toBe(
      'Cy, your partner, is now Dorothy.',
    )
    expect(line({ t: 'nudged', seat: 1 })).toBe('Time’s up for Bob.')
    expect(line({ t: 'turn_started', seat: 1, turn: 2 })).toBeNull()
    expect(
      line({
        t: 'game_over',
        outcome: { winners: [0], reason: 'trophies' },
        reveal: { identities: [] },
      }),
    ).toBeNull()
  })

  it('keeps the newest lines first, up to a limit, and can leave out private news', () => {
    const events: SpyRingEvent[] = [
      { t: 'nudged', seat: 0 },
      { t: 'your_identity', card: 12 },
      { t: 'turn_started', seat: 1, turn: 2 },
      { t: 'nobody', seat: 1, target: 7 },
    ]
    expect(spyCaseLog(t, 'en', room, events, 9, false)).toEqual([
      'Bob tried to catch Duke. Nobody answered.',
      'You are Gloria.',
      'Time’s up for Ann.',
    ])
    expect(spyCaseLog(t, 'en', room, events, 9, true)).toHaveLength(2)
    expect(spyCaseLog(t, 'en', room, events, 1, false)).toHaveLength(1)
  })

  it('says who is deciding, and what the phone of the one deciding says', () => {
    expect(spyPromptText(t, room, spyView())).toBe('Ann to move.')
    expect(
      spyPromptText(
        t,
        room,
        spyView({ pending: { id: 2, actor: 1, kind: 'substep', prompt: 'collapse_more' } }),
      ),
    ).toBe('Bob may close up the city again.')
    expect(spyPromptText(t, room, spyView({ pending: undefined }))).toBe('')
    expect(spyYourPromptText(t, spyView())).toBe('Your turn. Take one action.')
    expect(spyYourPromptText(t, spyView({ pending: undefined }))).toBe('')
  })

  it('names the winner: a lone spy, or an agency with its agents', () => {
    expect(spyWinner(t, room, spyView())).toBe('')
    expect(spyWinner(t, room, spyView({ outcome: { winners: [1], reason: 'trophies' } }))).toBe(
      'Bob wins',
    )
    const teams = spyView({
      teamPlay: true,
      sides: [
        { seats: [0, 2], trophies: [] },
        { seats: [1, 3], trophies: [] },
      ],
      outcome: { winners: [1, 3], reason: 'trophies' },
    })
    expect(spyWinner(t, room, teams)).toBe('Grey Fedora wins: Bob, Di')
    expect(agencyName(t, 4)).toBe('Black Orchid')
  })
})
