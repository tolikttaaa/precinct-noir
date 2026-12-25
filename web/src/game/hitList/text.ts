import type { TFunction } from 'i18next'
import type { HitListEvent, HitListView, RoomView } from '../../protocol/generated'
import { direction } from '../motion'
import { seatName } from '../shadowDuel/moves'
import { seatMark } from '../seatMark'
import { genderOf, suspectName } from '../suspects'

type Prompt =
  'choose_identity' | 'new_identity' | 'turn' | 'exonerate_place' | 'return_card' | 'collapse_more'

type Reason = 'list_complete' | 'sleuth_eliminated' | 'hitman_exposed'

/** Events that only this device saw; phones keep them out of the visible log, the file shows them. */
const PRIVATE = new Set<HitListEvent['t']>(['you_drew', 'your_identity'])

/** One case-log line for [event], or `null` for events that only move the turn along. */
export function hitLogLine(
  t: TFunction,
  language: string,
  room: RoomView,
  event: HitListEvent,
  /** Tag the players' names for the highlighter (see seatMark). */
  marked = false,
): string | null {
  const name = (id: number) => suspectName(id, language)
  const player = (seat: number) =>
    marked ? seatMark(seat, seatName(room, seat)) : seatName(room, seat)
  switch (event.t) {
    case 'game_started':
      return t('hit.log.started', {
        hitman: player(event.hitman),
        sleuth: player(event.sleuth),
        count: event.listSize,
      })
    case 'target_revealed': {
      const skipped =
        event.skipped.length > 0
          ? t('hit.log.skipped', { names: event.skipped.map(name).join(', ') })
          : ''
      const next =
        event.target === undefined
          ? t('hit.log.listDone')
          : t('hit.log.target', { name: name(event.target), count: event.left })
      return skipped ? `${skipped} ${next}` : next
    }
    case 'killed': {
      const lines = [
        t('duel.log.killed', { victim: name(event.victim), context: genderOf(event.victim) }),
        event.wasTarget && t('hit.log.targetDown'),
        event.fromHand && t('hit.log.fromHand', { name: name(event.victim) }),
        event.sleuthHit && t('hit.log.sleuthHit', { player: player(event.seat === 0 ? 1 : 0) }),
      ]
      return lines.filter(Boolean).join(' ')
    }
    case 'escaped':
      if (event.exonerated !== undefined) {
        return t('hit.log.escaped', { name: name(event.exonerated) })
      }
      return event.discarded === undefined
        ? null
        : t('hit.log.escapeFailed', {
            name: name(event.discarded),
            context: genderOf(event.discarded),
          })
    case 'exposed':
      return t(event.correct ? 'hit.log.exposed' : 'hit.log.wrong', {
        player: player(event.seat),
        name: name(event.target),
      })
    case 'list_card_returned':
      return t('hit.log.returned', { count: event.left })
    case 'exonerated': {
      const card = name(event.card)
      const line = event.placed
        ? t('duel.log.cleared', { player: player(event.seat), name: card })
        : t('duel.log.clearedDead', {
            player: player(event.seat),
            name: card,
            context: genderOf(event.card),
          })
      if (event.hitmanAdjacent === undefined) return line
      return `${line} ${t(event.hitmanAdjacent ? 'hit.log.hitmanNear' : 'hit.log.hitmanFar', { name: card })}`
    }
    case 'shifted':
      return t(`duel.log.shifted_${event.line.axis}`, {
        player: player(event.seat),
        n: event.line.index + 1,
        dir: t(`duel.dir.${direction(event.line, event.by)}`),
      })
    case 'collapsed':
      return t('duel.log.collapsed', {
        player: player(event.seat),
        names: event.removed.map(name).join(', '),
      })
    case 'identity_chosen':
      return t('duel.log.identityChosen', { player: player(event.seat) })
    case 'cards_drawn':
      return t('duel.log.cardsDrawn', { player: player(event.seat), count: event.count })
    case 'you_drew':
      return t('duel.log.youDrew', { names: event.cards.map(name).join(', ') })
    case 'your_identity':
      return t('duel.log.yourIdentity', { name: name(event.card) })
    case 'nudged':
      return t('duel.log.nudged', { player: player(event.seat) })
    case 'turn_started':
    case 'game_over':
      return null
  }
}

/** The case log, newest first, at most [limit] lines; [publicOnly] drops this device's private draws. */
export function hitCaseLog(
  t: TFunction,
  language: string,
  room: RoomView,
  events: readonly HitListEvent[],
  limit: number,
  publicOnly: boolean,
  marked = false,
): string[] {
  const lines: string[] = []
  for (let i = events.length - 1; i >= 0 && lines.length < limit; i--) {
    const event = events[i]
    if (publicOnly && PRIVATE.has(event.t)) continue
    const line = hitLogLine(t, language, room, event, marked)
    if (line !== null) lines.push(line)
  }
  return lines
}

/** What the board says is happening: who must decide what. */
export function hitPromptText(t: TFunction, room: RoomView, view: HitListView): string {
  const pending = view.pending
  if (!pending) return ''
  return t(`hit.prompt.${pending.prompt as Prompt}`, { name: seatName(room, pending.actor) })
}

/** What this player's phone says when the decision is theirs. */
export function hitYourPromptText(t: TFunction, view: HitListView): string {
  return view.pending ? t(`hit.yourPrompt.${view.pending.prompt as Prompt}`) : ''
}

/** Why the game ended. */
export function hitReason(t: TFunction, reason: string): string {
  return t(`hit.over.reason.${reason as Reason}`)
}
