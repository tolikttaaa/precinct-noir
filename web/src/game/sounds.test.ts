import { describe, expect, it } from 'vitest'
import { catCues, cuesFor, duelCues, hitCues, spyCues } from './sounds'

describe('duelCues', () => {
  it.each([
    [{ t: 'game_started', killer: 0, inspector: 1 }, [['stamp', 0]]],
    [{ t: 'killed', seat: 0, victim: 3, kills: 1 }, [['shot', 0]]],
    [{ t: 'accused', seat: 1, target: 3, correct: false }, [['slam', 0]]],
    [{ t: 'shifted', seat: 0, line: { axis: 'row', index: 1 }, by: 1 }, [['slide', 0]]],
    [{ t: 'collapsed', seat: 0, direction: 'rows', removed: [1] }, [['rumble', 0]]],
    [{ t: 'disguised', seat: 0, discarded: 4 }, [['coat', 0]]],
    [
      { t: 'disguised', seat: 0, exonerated: 4 },
      [
        ['coat', 0],
        ['stamp', 0.45],
      ],
    ],
    [{ t: 'exonerated', seat: 1, card: 4, placed: false }, [['deal', 0]]],
    [{ t: 'exonerated', seat: 1, card: 4, placed: true, killerAdjacent: false }, [['stamp', 0]]],
    [
      { t: 'cards_drawn', seat: 1, count: 5 },
      [
        ['deal', 0],
        ['deal', 0.12],
        ['deal', 0.24],
        ['deal', 0.36],
      ],
    ],
    [{ t: 'identity_chosen', seat: 1 }, [['deal', 0]]],
    [{ t: 'nudged', seat: 1 }, [['clock', 0]]],
    [
      { t: 'game_over', outcome: { winners: [1], reason: 'killer_caught' }, reveal: {} },
      [['caseClosed', 0.25]],
    ],
    [
      { t: 'game_over', outcome: { winners: [0], reason: 'kill_quota' }, reveal: {} },
      [['killerWins', 0.25]],
    ],
    [{ t: 'turn_started', seat: 0, turn: 2 }, []],
    [{ t: 'you_drew', cards: [1] }, []],
  ])('%o sounds like %o', (event, cues) => {
    expect(duelCues(event)).toEqual(cues)
  })

  it('belongs to Shadow Duel; Spy Ring has its own; other modes are silent', () => {
    expect(cuesFor('killer_inspector')).toBe(duelCues)
    expect(cuesFor('spy_games')).toBe(spyCues)
    expect(cuesFor('hitman_sleuth')).toBe(hitCues)
    expect(cuesFor('master_thief')).toBe(catCues)
    expect(cuesFor('heist')).toBeUndefined()
    expect(cuesFor(undefined)).toBeUndefined()
  })
})

describe('spyCues', () => {
  it.each([
    [
      { t: 'game_started', sides: [[0], [1], [2]], order: [0, 1, 2], trophiesToWin: 4 },
      [['stamp', 0]],
    ],
    [
      { t: 'caught', seat: 0, target: 3, caught: 1, trophies: 1, passedOver: [] },
      [
        ['slam', 0],
        ['shot', 0.2],
      ],
    ],
    [{ t: 'nobody', seat: 0, target: 3 }, [['slam', 0]]],
    [
      { t: 'interrogated', seat: 0, target: 3, hands: [0] },
      [
        ['key', 0],
        ['key', 0.11],
        ['key', 0.24],
      ],
    ],
    [{ t: 'shifted', seat: 0, line: { axis: 'row', index: 1 }, by: 1 }, [['slide', 0]]],
    [{ t: 'collapsed', seat: 0, direction: 'rows', removed: [1] }, [['rumble', 0]]],
    [{ t: 'nudged', seat: 1 }, [['clock', 0]]],
    [
      { t: 'game_over', outcome: { winners: [1], reason: 'trophies' }, reveal: {} },
      [['caseClosed', 0.25]],
    ],
    [{ t: 'your_identity', card: 1 }, []],
    [{ t: 'partner_identity', seat: 1, card: 1 }, []],
  ])('%o sounds like %o', (event, cues) => {
    expect(spyCues(event)).toEqual(cues)
  })
})

describe('hitCues', () => {
  it.each([
    [{ t: 'game_started', hitman: 0, sleuth: 1, listSize: 4 }, [['stamp', 0]]],
    [
      { t: 'killed', seat: 0, victim: 3, fromHand: false, wasTarget: false, sleuthHit: false },
      [['shot', 0]],
    ],
    [
      { t: 'killed', seat: 0, victim: 3, fromHand: false, wasTarget: true, sleuthHit: false },
      [
        ['shot', 0],
        ['stamp', 0.4],
      ],
    ],
    [{ t: 'escaped', seat: 0, discarded: 4 }, [['coat', 0]]],
    [
      { t: 'escaped', seat: 0, exonerated: 4 },
      [
        ['coat', 0],
        ['stamp', 0.45],
      ],
    ],
    [{ t: 'exposed', seat: 1, target: 3, correct: false }, [['slam', 0]]],
    [{ t: 'list_card_returned', left: 1 }, [['deal', 0]]],
    [{ t: 'exonerated', seat: 1, card: 4, placed: true }, [['stamp', 0]]],
    [{ t: 'exonerated', seat: 1, card: 4, placed: false }, [['deal', 0]]],
    [
      { t: 'cards_drawn', seat: 1, count: 3 },
      [
        ['deal', 0],
        ['deal', 0.12],
        ['deal', 0.24],
      ],
    ],
    [{ t: 'identity_chosen', seat: 1 }, [['deal', 0]]],
    [{ t: 'shifted', seat: 0, line: { axis: 'row', index: 1 }, by: 1 }, [['slide', 0]]],
    [{ t: 'collapsed', seat: 0, direction: 'rows', removed: [1] }, [['rumble', 0]]],
    [{ t: 'nudged', seat: 1 }, [['clock', 0]]],
    [
      { t: 'game_over', outcome: { winners: [1], reason: 'hitman_exposed' }, reveal: {} },
      [['caseClosed', 0.25]],
    ],
    [
      { t: 'game_over', outcome: { winners: [0], reason: 'list_complete' }, reveal: {} },
      [['killerWins', 0.25]],
    ],
    [{ t: 'your_identity', card: 1 }, []],
  ])('%o sounds like %o', (event, cues) => {
    expect(hitCues(event)).toEqual(cues)
  })
})

describe('catCues', () => {
  const caught = { winners: [1], reason: 'thief_caught' }
  const robbed = { winners: [0], reason: 'all_stolen' }
  it.each([
    [{ t: 'game_started', thief: 0, chief: 1 }, [['stamp', 0]]],
    [{ t: 'sworn_in', seat: 1, officer: 3 }, [['stamp', 0]]],
    [{ t: 'stole', seat: 0, from: 3, stolen: 1 }, [['slide', 0]]],
    [{ t: 'grabbed', seat: 0, from: 3, stolen: 1 }, [['slide', 0]]],
    [{ t: 'disguised', seat: 0 }, [['coat', 0]]],
    [{ t: 'accused', seat: 1, target: 3, correct: false }, [['slam', 0]]],
    [
      { t: 'accused', seat: 1, target: 3, correct: true },
      [
        ['slam', 0],
        ['stamp', 0.2],
      ],
    ],
    [{ t: 'dismissed', seat: 1, officer: 3 }, [['deal', 0]]],
    [{ t: 'identity_chosen', seat: 0 }, [['deal', 0]]],
    [
      { t: 'cards_drawn', seat: 0, count: 3 },
      [
        ['deal', 0],
        ['deal', 0.12],
        ['deal', 0.24],
      ],
    ],
    [{ t: 'shifted', seat: 0, line: { axis: 'row', index: 1 }, by: 1 }, [['slide', 0]]],
    [{ t: 'nudged', seat: 1 }, [['clock', 0]]],
    [{ t: 'game_over', outcome: caught, game: caught, reveal: {} }, [['caseClosed', 0.25]]],
    [{ t: 'game_over', outcome: robbed, game: robbed, reveal: {} }, [['killerWins', 0.25]]],
    [{ t: 'your_identity', card: 3 }, []],
  ])('%o sounds like %o', (event, cues) => {
    expect(catCues(event)).toEqual(cues)
  })
})
