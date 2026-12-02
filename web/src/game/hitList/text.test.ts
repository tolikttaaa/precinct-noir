import i18next from 'i18next'
import { beforeAll, describe, expect, it } from 'vitest'
import type { HitListEvent } from '../../protocol/generated'
import { hitView, member, roomView } from '../../test/fixtures'
import { hitCaseLog, hitLogLine, hitPromptText, hitReason, hitYourPromptText } from './text'

const room = roomView({
  status: 'in_game',
  round: 1,
  members: [member(1, 'Ann'), member(2, 'Bob')],
  seats: [1, 2],
})

describe('The Hit List texts', () => {
  let t: typeof i18next.t
  beforeAll(async () => {
    await i18next.changeLanguage('en')
    t = i18next.t.bind(i18next)
  })
  const line = (event: HitListEvent) => hitLogLine(t, 'en', room, event)

  it('writes a case-log line for every public event', () => {
    expect(line({ t: 'game_started', hitman: 0, sleuth: 1, listSize: 4 })).toBe(
      'Ann is the hitman. Bob is the sleuth. The list holds 4 names.',
    )
    expect(line({ t: 'target_revealed', target: 24, skipped: [], left: 3 })).toBe(
      'Next target: Nora. 3 names still face down.',
    )
    expect(line({ t: 'target_revealed', target: 22, skipped: [23], left: 0 })).toBe(
      'Crossed off, already dead: Milo. Next target: Mabel. 0 names still face down.',
    )
    expect(line({ t: 'target_revealed', skipped: [], left: 0 })).toBe('The list is done.')
    expect(
      line({
        t: 'killed',
        seat: 0,
        victim: 7,
        fromHand: false,
        wasTarget: false,
        sleuthHit: false,
      }),
    ).toBe('Duke was killed.')
    expect(
      line({ t: 'killed', seat: 0, victim: 13, fromHand: true, wasTarget: true, sleuthHit: true }),
    ).toBe(
      'Gus was killed. A target is crossed off the list. Gus was in the sleuth’s hand and is discarded. That was the sleuth’s cover! Bob must pick a new identity.',
    )
    expect(
      line({
        t: 'killed',
        seat: 1,
        victim: 13,
        fromHand: false,
        wasTarget: false,
        sleuthHit: true,
      }),
    ).toBe('Gus was killed. That was the sleuth’s cover! Ann must pick a new identity.')
    expect(line({ t: 'escaped', seat: 0, exonerated: 12 })).toBe(
      'The hitman slipped into a new identity. Gloria is cleared, and one more name joins the list.',
    )
    expect(line({ t: 'escaped', seat: 0, discarded: 20 })).toBe(
      'The hitman tried to slip away, but Lillian is no longer alive.',
    )
    expect(line({ t: 'escaped', seat: 0 })).toBeNull()
    expect(line({ t: 'exposed', seat: 1, target: 12, correct: true })).toBe(
      'Bob exposed Gloria: that’s the hitman!',
    )
    expect(line({ t: 'exposed', seat: 1, target: 7, correct: false })).toBe(
      'Bob pointed at Duke: not the hitman.',
    )
    expect(line({ t: 'list_card_returned', left: 1 })).toBe(
      'A face-down name leaves the list. 1 is still face down.',
    )
    expect(line({ t: 'exonerated', seat: 1, card: 7, placed: true, hitmanAdjacent: true })).toBe(
      'Bob cleared Duke. The hitman is next to Duke.',
    )
    expect(line({ t: 'exonerated', seat: 1, card: 7, placed: true, hitmanAdjacent: false })).toBe(
      'Bob cleared Duke. The hitman is not next to Duke.',
    )
    expect(line({ t: 'exonerated', seat: 1, card: 0, placed: false })).toBe(
      'Bob put Ada face up, but Ada is no longer alive.',
    )
    expect(line({ t: 'shifted', seat: 0, line: { axis: 'row', index: 1 }, by: 1 })).toBe(
      'Ann shifted row 2 right.',
    )
    expect(line({ t: 'collapsed', seat: 1, direction: 'rows', removed: [0, 6] })).toBe(
      'Bob closed up the city. Removed: Ada, Dorothy.',
    )
    expect(line({ t: 'identity_chosen', seat: 1 })).toBe('Bob has chosen an identity.')
    expect(line({ t: 'cards_drawn', seat: 1, count: 3 })).toBe('Bob drew 3 cards.')
    expect(line({ t: 'you_drew', cards: [1, 2] })).toBe('You drew Abe, Beatrice.')
    expect(line({ t: 'your_identity', card: 12 })).toBe('You are Gloria.')
    expect(line({ t: 'nudged', seat: 0 })).toBe('Time’s up for Ann.')
    expect(line({ t: 'turn_started', seat: 0, turn: 2 })).toBeNull()
    expect(
      line({
        t: 'game_over',
        outcome: { winners: [0], reason: 'list_complete' },
        reveal: { seats: [], hitList: [] },
      }),
    ).toBeNull()
  })

  it('keeps the newest lines first, up to a limit, and can leave out private news', () => {
    const events: HitListEvent[] = [
      { t: 'nudged', seat: 0 },
      { t: 'your_identity', card: 12 },
      { t: 'turn_started', seat: 1, turn: 2 },
      { t: 'exposed', seat: 1, target: 7, correct: false },
    ]
    expect(hitCaseLog(t, 'en', room, events, 9, false)).toEqual([
      'Bob pointed at Duke: not the hitman.',
      'You are Gloria.',
      'Time’s up for Ann.',
    ])
    expect(hitCaseLog(t, 'en', room, events, 9, true)).toHaveLength(2)
    expect(hitCaseLog(t, 'en', room, events, 1, false)).toHaveLength(1)
  })

  it('says who is deciding, what the phone of the one deciding says, and why it ended', () => {
    expect(hitPromptText(t, room, hitView())).toBe('Ann to move.')
    expect(
      hitPromptText(
        t,
        room,
        hitView({ pending: { id: 2, actor: 1, kind: 'forced', prompt: 'new_identity' } }),
      ),
    ).toBe('Bob, the sleuth, lost their cover and is choosing a new one.')
    expect(hitPromptText(t, room, hitView({ pending: undefined }))).toBe('')
    expect(hitYourPromptText(t, hitView())).toBe('Your turn. Take one action.')
    expect(hitYourPromptText(t, hitView({ pending: undefined }))).toBe('')
    expect(hitReason(t, 'list_complete')).toBe('The hitman finished the list.')
    expect(hitReason(t, 'sleuth_eliminated')).toBe('The sleuth ran out of covers.')
    expect(hitReason(t, 'hitman_exposed')).toBe('The sleuth exposed the hitman.')
  })
})
