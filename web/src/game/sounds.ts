import type {
  CatBurglarEvent,
  HitListEvent,
  ShadowDuelEvent,
  SpyRingEvent,
} from '../protocol/generated'
import type { Cue, Cues } from '../sound/useEventSounds'
import { CAT_BURGLAR } from './catBurglar/cat'
import { HIT_LIST } from './hitList/hit'
import { SHADOW_DUEL } from './shadowDuel/moves'
import { SPY_RING } from './spyRing/spy'

/**
 * What the room hears for each public Shadow Duel event. The sounds follow only what everyone can see;
 * private events (the cards in your own hand) stay silent.
 */
export function duelCues(event: unknown): readonly Cue[] {
  const e = event as ShadowDuelEvent
  switch (e.t) {
    case 'game_started':
      return [['stamp', 0]]
    case 'killed':
      return [['shot', 0]]
    case 'accused':
      return [['slam', 0]]
    case 'shifted':
      return [['slide', 0]]
    case 'collapsed':
      return [['rumble', 0]]
    case 'disguised':
      // A new face; when the old one is cleared in public, its card is stamped.
      return e.exonerated === undefined
        ? [['coat', 0]]
        : [
            ['coat', 0],
            ['stamp', 0.45],
          ]
    case 'exonerated':
      // The card was just drawn (with its own sound): it is stamped onto the board, or discarded.
      return e.placed ? [['stamp', 0]] : [['deal', 0]]
    case 'cards_drawn':
      return Array.from({ length: Math.min(e.count, 4) }, (_, i): Cue => ['deal', i * 0.12])
    case 'identity_chosen':
      return [['deal', 0]]
    case 'nudged':
      return [['clock', 0]]
    case 'game_over':
      return [[e.outcome.reason === 'killer_caught' ? 'caseClosed' : 'killerWins', 0.25]]
    default:
      return []
  }
}

/**
 * What the room hears in Spy Ring. A catch is a door slammed open; a hit adds the shot, a miss stays at the
 * slam. An interrogation is typed into the record. Private news (a new identity) stays silent.
 */
export function spyCues(event: unknown): readonly Cue[] {
  const e = event as SpyRingEvent
  switch (e.t) {
    case 'game_started':
      return [['stamp', 0]]
    case 'caught':
      return [
        ['slam', 0],
        ['shot', 0.2],
      ]
    case 'nobody':
      return [['slam', 0]]
    case 'interrogated':
      return [
        ['key', 0],
        ['key', 0.11],
        ['key', 0.24],
      ]
    case 'shifted':
      return [['slide', 0]]
    case 'collapsed':
      return [['rumble', 0]]
    case 'nudged':
      return [['clock', 0]]
    case 'game_over':
      return [['caseClosed', 0.25]]
    default:
      return []
  }
}

/**
 * What the room hears in The Hit List. A kill is a shot; a target crossed off is stamped too. An escape is
 * a coat thrown on; an exposure, a door slammed open. Private news (cards and identities) stays silent.
 */
export function hitCues(event: unknown): readonly Cue[] {
  const e = event as HitListEvent
  switch (e.t) {
    case 'game_started':
      return [['stamp', 0]]
    case 'killed':
      return e.wasTarget
        ? [
            ['shot', 0],
            ['stamp', 0.4],
          ]
        : [['shot', 0]]
    case 'escaped':
      return e.exonerated === undefined
        ? [['coat', 0]]
        : [
            ['coat', 0],
            ['stamp', 0.45],
          ]
    case 'exposed':
      return [['slam', 0]]
    case 'list_card_returned':
      return [['deal', 0]]
    case 'exonerated':
      return e.placed ? [['stamp', 0]] : [['deal', 0]]
    case 'cards_drawn':
      return Array.from({ length: Math.min(e.count, 3) }, (_, i): Cue => ['deal', i * 0.12])
    case 'identity_chosen':
      return [['deal', 0]]
    case 'shifted':
      return [['slide', 0]]
    case 'collapsed':
      return [['rumble', 0]]
    case 'nudged':
      return [['clock', 0]]
    case 'game_over':
      return [[e.outcome.reason === 'hitman_exposed' ? 'caseClosed' : 'killerWins', 0.25]]
    default:
      return []
  }
}

/**
 * What the room hears in Cat Burglar. A theft is a quick slide of a drawer; a free grab too. A disguise is a
 * coat thrown on, a swearing-in a stamp, an arrest a door slammed open (with the shot when it's the thief).
 */
export function catCues(event: unknown): readonly Cue[] {
  const e = event as CatBurglarEvent
  switch (e.t) {
    case 'game_started':
    case 'sworn_in':
      return [['stamp', 0]]
    case 'stole':
    case 'grabbed':
      return [['slide', 0]]
    case 'disguised':
      return [['coat', 0]]
    case 'accused':
      return e.correct
        ? [
            ['slam', 0],
            ['stamp', 0.2],
          ]
        : [['slam', 0]]
    case 'dismissed':
    case 'identity_chosen':
      return [['deal', 0]]
    case 'cards_drawn':
      return Array.from({ length: Math.min(e.count, 3) }, (_, i): Cue => ['deal', i * 0.12])
    case 'shifted':
      return [['slide', 0]]
    case 'nudged':
      return [['clock', 0]]
    case 'game_over':
      return [[e.game.reason === 'thief_caught' ? 'caseClosed' : 'killerWins', 0.25]]
    default:
      return []
  }
}

const CUES: Readonly<Record<string, Cues>> = {
  [SHADOW_DUEL]: duelCues,
  [SPY_RING]: spyCues,
  [HIT_LIST]: hitCues,
  [CAT_BURGLAR]: catCues,
}

/** The event sounds for [mode], if it has any. */
export function cuesFor(mode: string | undefined): Cues | undefined {
  return mode === undefined ? undefined : CUES[mode]
}
