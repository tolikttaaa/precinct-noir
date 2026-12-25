import type { TFunction } from 'i18next'
import type { RoomView, SpyRingEvent, SpyRingView } from '../../protocol/generated'
import { direction } from '../motion'
import { genderOf, suspectName } from '../suspects'
import { seatName } from '../shadowDuel/moves'
import { seatMark } from '../seatMark'

type Prompt = 'turn' | 'collapse_more'

/** Events only this device saw; phones keep them out of the visible log (the file shows them). */
const PRIVATE = new Set<SpyRingEvent['t']>(['your_identity', 'partner_identity'])

/** Agencies' code names, by side, in the order the server lists the sides. */
const AGENCY_KEYS = ['orchid', 'fedora', 'key', 'ledger'] as const

/** An agency's code name. */
export function agencyName(t: TFunction, side: number): string {
  return t(`spy.agency.${AGENCY_KEYS[side % AGENCY_KEYS.length]}`)
}

/** Names joined for a sentence. */
function names(t: TFunction, list: readonly string[]): string {
  return list.length === 0 ? t('spy.log.noOne') : list.join(', ')
}

/** One case-log line for [event], or `null` for events that only move the turn along. */
export function spyLogLine(
  t: TFunction,
  language: string,
  room: RoomView,
  event: SpyRingEvent,
  /** Tag the players' names for the highlighter (see seatMark). */
  marked = false,
): string | null {
  const name = (id: number) => suspectName(id, language)
  const player = (seat: number) =>
    marked ? seatMark(seat, seatName(room, seat)) : seatName(room, seat)
  switch (event.t) {
    case 'game_started':
      return event.sides.some((side) => side.length > 1)
        ? t('spy.log.startedTeams', { count: event.sides.length, goal: event.trophiesToWin })
        : t('spy.log.startedAlone', { goal: event.trophiesToWin })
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
    case 'caught': {
      const line = t('spy.log.caught', {
        player: player(event.seat),
        name: name(event.target),
        caught: player(event.caught),
        context: genderOf(event.target),
      })
      if (event.passedOver.length === 0) return line
      return `${line} ${t('spy.log.passedOver', { names: event.passedOver.map(name).join(', ') })}`
    }
    case 'nobody':
      return t('spy.log.nobody', { player: player(event.seat), name: name(event.target) })
    case 'interrogated':
      return t('spy.log.interrogated', {
        player: player(event.seat),
        name: name(event.target),
        hands: names(t, event.hands.map(player)),
      })
    case 'your_identity':
      return t('duel.log.yourIdentity', { name: name(event.card) })
    case 'partner_identity':
      return t('spy.log.partnerIdentity', { player: player(event.seat), name: name(event.card) })
    case 'nudged':
      return t('duel.log.nudged', { player: player(event.seat) })
    case 'turn_started':
    case 'game_over':
      return null
  }
}

/** The case log, newest first, at most [limit] lines; [publicOnly] drops this device's private news. */
export function spyCaseLog(
  t: TFunction,
  language: string,
  room: RoomView,
  events: readonly SpyRingEvent[],
  limit: number,
  publicOnly: boolean,
  marked = false,
): string[] {
  const lines: string[] = []
  for (let i = events.length - 1; i >= 0 && lines.length < limit; i--) {
    const event = events[i]
    if (publicOnly && PRIVATE.has(event.t)) continue
    const line = spyLogLine(t, language, room, event, marked)
    if (line !== null) lines.push(line)
  }
  return lines
}

/** What the board says is happening: who must decide what. */
export function spyPromptText(t: TFunction, room: RoomView, view: SpyRingView): string {
  const pending = view.pending
  if (!pending) return ''
  return t(`spy.prompt.${pending.prompt as Prompt}`, { name: seatName(room, pending.actor) })
}

/** What this player's phone says when the decision is theirs. */
export function spyYourPromptText(t: TFunction, view: SpyRingView): string {
  return view.pending ? t(`spy.yourPrompt.${view.pending.prompt as Prompt}`) : ''
}

/** How the game ended, in a line. */
export function spyWinner(t: TFunction, room: RoomView, view: SpyRingView): string {
  const outcome = view.outcome
  if (!outcome) return ''
  const players = outcome.winners.map((seat) => seatName(room, seat)).join(', ')
  if (!view.teamPlay) return t('spy.over.winner', { name: players })
  const side = view.sides.findIndex((s) => s.seats.includes(outcome.winners[0]))
  return t('spy.over.agencyWins', { agency: agencyName(t, side), names: players })
}
