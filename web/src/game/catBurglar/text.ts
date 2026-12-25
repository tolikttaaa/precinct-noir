import type { TFunction } from 'i18next'
import type { CatBurglarEvent, CatBurglarView, RoomView } from '../../protocol/generated'
import { direction } from '../motion'
import { seatName } from '../shadowDuel/moves'
import { seatMark } from '../seatMark'
import { suspectName } from '../suspects'

type Prompt = 'choose_officer' | 'choose_identity' | 'turn' | 'dismiss' | 'free_grab'

type Reason = 'all_stolen' | 'thief_caught' | 'match_won' | 'match_drawn'

/** Events that only this device saw; phones keep them out of the visible log, the file shows them. */
const PRIVATE = new Set<CatBurglarEvent['t']>(['you_drew', 'your_identity', 'your_officer'])

/** One case-log line for [event], or `null` for events that only move the turn along. */
export function catLogLine(
  t: TFunction,
  language: string,
  room: RoomView,
  event: CatBurglarEvent,
  /** Tag the players' names for the highlighter (see seatMark). */
  marked = false,
): string | null {
  const name = (id: number) => suspectName(id, language)
  const player = (seat: number) =>
    marked ? seatMark(seat, seatName(room, seat)) : seatName(room, seat)
  switch (event.t) {
    case 'game_started': {
      const line = t('cat.log.started', { thief: player(event.thief), chief: player(event.chief) })
      return event.game === undefined
        ? line
        : `${t('cat.log.matchGame', { n: event.game })} ${line}`
    }
    case 'officers_posted':
      return t('cat.log.posted', { names: event.officers.map(name).join(', ') })
    case 'stole':
      return t('cat.log.stole', { name: name(event.from), count: event.stolen })
    case 'disguised':
      return t('cat.log.disguised')
    case 'accused':
      return t(event.correct ? 'cat.log.caught' : 'cat.log.missed', {
        player: player(event.seat),
        name: name(event.target),
      })
    case 'sworn_in':
      return t('cat.log.swornIn', { name: name(event.officer) })
    case 'dismissed':
      return t('cat.log.dismissed', { name: name(event.officer) })
    case 'grabbed':
      return t('cat.log.grabbed', { name: name(event.from), count: event.stolen })
    case 'shifted':
      return t(`duel.log.shifted_${event.line.axis}`, {
        player: player(event.seat),
        n: event.line.index + 1,
        dir: t(`duel.dir.${direction(event.line, event.by)}`),
      })
    case 'identity_chosen':
      return t('duel.log.identityChosen', { player: player(event.seat) })
    case 'cards_drawn':
      return t('duel.log.cardsDrawn', { player: player(event.seat), count: event.count })
    case 'you_drew':
      return t('duel.log.youDrew', { names: event.cards.map(name).join(', ') })
    case 'your_identity':
      return t('duel.log.yourIdentity', { name: name(event.card) })
    case 'your_officer':
      return t('cat.log.yourOfficer', { name: name(event.card) })
    case 'nudged':
      return t('duel.log.nudged', { player: player(event.seat) })
    case 'turn_started':
    case 'game_over':
      return null
  }
}

/** The case log, newest first, at most [limit] lines; [publicOnly] drops this device's private draws. */
export function catCaseLog(
  t: TFunction,
  language: string,
  room: RoomView,
  events: readonly CatBurglarEvent[],
  limit: number,
  publicOnly: boolean,
  marked = false,
): string[] {
  const lines: string[] = []
  for (let i = events.length - 1; i >= 0 && lines.length < limit; i--) {
    const event = events[i]
    if (publicOnly && PRIVATE.has(event.t)) continue
    const line = catLogLine(t, language, room, event, marked)
    if (line !== null) lines.push(line)
  }
  return lines
}

/** What the board says is happening: who must decide what. */
export function catPromptText(t: TFunction, room: RoomView, view: CatBurglarView): string {
  const pending = view.pending
  if (!pending) return ''
  return t(`cat.prompt.${pending.prompt as Prompt}`, { name: seatName(room, pending.actor) })
}

/** What this player's phone says when the decision is theirs. */
export function catYourPromptText(t: TFunction, view: CatBurglarView): string {
  return view.pending ? t(`cat.yourPrompt.${view.pending.prompt as Prompt}`) : ''
}

/** Why the game (or the match) ended. */
export function catReason(t: TFunction, reason: string): string {
  return t(`cat.over.reason.${reason as Reason}`)
}
