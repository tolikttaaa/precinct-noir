import { describe, expect, it } from 'vitest'
import i18n from 'i18next'
import type { CatBurglarEvent } from '../../protocol/generated'
import { catView, member, roomView } from '../../test/fixtures'
import { CAT_BURGLAR, catOf, readCatMoves } from './cat'
import { catCaseLog, catLogLine, catPromptText, catReason, catYourPromptText } from './text'

const room = roomView({
  status: 'in_game',
  round: 1,
  members: [member(1, 'Ann'), member(2, 'Bob')],
  seats: [1, 2],
})
const t = i18n.t.bind(i18n)
const line = (event: CatBurglarEvent, language = 'en') => catLogLine(t, language, room, event)

describe('the Cat Burglar case log', () => {
  it('writes every public event', () => {
    expect(line({ t: 'game_started', thief: 0, chief: 1 })).toBe(
      'Ann is the cat burglar. Bob is the police chief.',
    )
    expect(line({ t: 'game_started', thief: 1, chief: 0, game: 2 })).toBe(
      'Game 2 of 2. Bob is the cat burglar. Ann is the police chief.',
    )
    expect(line({ t: 'officers_posted', seat: 1, officers: [0, 24] })).toBe(
      'Officers in uniform: Ada, Nora.',
    )
    expect(line({ t: 'stole', seat: 0, from: 13, stolen: 1 })).toBe(
      'The cat burglar robbed Gus. 1 treasure stolen.',
    )
    expect(line({ t: 'disguised', seat: 0 })).toBe('The cat burglar slipped into a disguise.')
    expect(line({ t: 'accused', seat: 1, target: 7, correct: true })).toBe(
      'Bob accused Duke: that’s the cat burglar!',
    )
    expect(line({ t: 'accused', seat: 1, target: 7, correct: false })).toBe(
      'Bob accused Duke: not the cat burglar.',
    )
    expect(line({ t: 'sworn_in', seat: 1, officer: 20 })).toBe('Lillian puts on a uniform.')
    expect(line({ t: 'dismissed', seat: 1, officer: 0 })).toBe('Ada is sent home.')
    expect(line({ t: 'grabbed', seat: 0, from: 4, stolen: 7 })).toBe(
      'The cat burglar grabbed the treasure of Cora for free. 7 treasures stolen.',
    )
    expect(line({ t: 'shifted', seat: 0, line: { axis: 'row', index: 2 }, by: 1 })).toBe(
      'Ann shifted row 3 right.',
    )
    expect(line({ t: 'identity_chosen', seat: 0 })).toBe('Ann has chosen an identity.')
    expect(line({ t: 'cards_drawn', seat: 0, count: 3 })).toBe('Ann drew 3 cards.')
    expect(line({ t: 'nudged', seat: 1 })).toBe('Time’s up for Bob.')
    expect(line({ t: 'turn_started', seat: 0, turn: 1 })).toBeNull()
  })

  it('writes the private events too, for the player and the watch page', () => {
    expect(line({ t: 'you_drew', cards: [1, 2] })).toBe('You drew Abe, Beatrice.')
    expect(line({ t: 'your_identity', card: 12 })).toBe('You are Gloria.')
    expect(line({ t: 'your_officer', card: 2 })).toBe('Your plainclothes officer is Beatrice.')
  })

  it('keeps private lines out of the public log, newest first, up to the limit', () => {
    const events: CatBurglarEvent[] = [
      { t: 'your_officer', card: 2 },
      { t: 'disguised', seat: 0 },
      { t: 'turn_started', seat: 1, turn: 2 },
      { t: 'stole', seat: 0, from: 13, stolen: 2 },
    ]
    expect(catCaseLog(t, 'en', room, events, 5, true)).toEqual([
      'The cat burglar robbed Gus. 2 treasures stolen.',
      'The cat burglar slipped into a disguise.',
    ])
    expect(catCaseLog(t, 'en', room, events, 1, false)).toHaveLength(1)
    expect(catCaseLog(t, 'en', room, events, 5, false)).toHaveLength(3)
  })

  it('speaks Russian with its plural forms', async () => {
    await i18n.changeLanguage('ru')
    expect(line({ t: 'stole', seat: 0, from: 13, stolen: 2 }, 'ru')).toMatch(
      /Украдено 2 сокровища\.$/,
    )
    expect(line({ t: 'stole', seat: 0, from: 13, stolen: 5 }, 'ru')).toMatch(
      /Украдено 5 сокровищ\.$/,
    )
    await i18n.changeLanguage('en')
  })
})

describe('the Cat Burglar prompts', () => {
  it('says who must decide what, on the board and on the phone', () => {
    expect(catPromptText(t, room, catView())).toBe('Ann to move.')
    const dismiss = catView({ pending: { id: 8, actor: 1, kind: 'substep', prompt: 'dismiss' } })
    expect(catPromptText(t, room, dismiss)).toBe(
      'Bob, the police chief, is choosing an officer to send home.',
    )
    expect(catYourPromptText(t, dismiss)).toBe(
      'Three officers are in uniform now. Pick the one who goes home.',
    )
    expect(catPromptText(t, room, catView({ pending: undefined }))).toBe('')
    expect(catYourPromptText(t, catView({ pending: undefined }))).toBe('')
    expect(catReason(t, 'match_drawn')).toBe('Both stole the same amount.')
  })
})

describe('reading a Cat Burglar game', () => {
  const game = { mode: CAT_BURGLAR, round: 1, view: catView(), legal: [] }

  it('finds the game for this room and round only', () => {
    const state = { game, events: [{ seq: 1, event: { t: 'disguised', seat: 0 } }] }
    expect(catOf(state as never, room)?.events).toEqual([{ t: 'disguised', seat: 0 }])
    expect(catOf(state as never, { ...room, status: 'lobby' })).toBeUndefined()
    expect(catOf({ ...state, game: { ...game, round: 2 } } as never, room)).toBeUndefined()
    expect(catOf({ ...state, game: { ...game, mode: 'other' } } as never, room)).toBeUndefined()
  })

  it('sorts the legal options for the phone', () => {
    const moves = readCatMoves([
      { t: 'target', action: 'steal', targets: [1, 2] },
      { t: 'shift', action: 'shift', moves: [{ line: { axis: 'row', index: 0 }, by: 1 }] },
      { t: 'simple', action: 'swear_in' },
      { t: 'pick', action: 'disguise', cards: [1, 2, 3], min: 1, max: 1 },
      { t: 'pick', action: 'dismiss', cards: [4, 5, 6], min: 1, max: 1 },
    ])
    expect(moves.target).toEqual({ action: 'steal', ids: new Set([1, 2]) })
    expect(moves.shifts).toHaveLength(1)
    expect(moves.simple).toEqual(['swear_in'])
    expect(moves.disguise?.cards).toEqual([1, 2, 3])
    expect(moves.pick?.action).toBe('dismiss')
  })
})
