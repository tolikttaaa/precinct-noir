import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { RoomView } from '../../protocol/generated'
import { Board, type ObserverMarks } from '../Board'
import { TvSide, type SideSlot } from '../TvSide'
import { suspectName } from '../suspects'
import { SpyCaseLog, SpyOutcome, SpyStickers } from './parts'
import { around, lastInterrogation, type SpyGame } from './spy'
import { spyPromptText } from './text'

/** How long the board outlines an interrogated square and shows the raised hands. */
export const HANDS_MS = 8000

/**
 * The board screen during Spy Ring: the city, the sides and their trophies, and the case log. After an
 * interrogation the square around the suspect is outlined and the spies who raised a hand are marked,
 * for a few seconds.
 */
export function SpyTv({
  room,
  spy,
  status,
  marks,
  side,
}: {
  room: RoomView
  spy: SpyGame
  status?: string
  /** What only an observer's board shows (see Board). */
  marks?: ObserverMarks
  /** Where the side panel goes instead of beside the city (the observer's folder). */
  side?: SideSlot
}) {
  const { t, i18n } = useTranslation()
  const { view, events } = spy
  const asked = lastInterrogation(events)
  // The marks fade once the interrogation is HANDS_MS old: [expired] remembers which event count it was.
  const [expired, setExpired] = useState<number>()
  const count = events.length
  useEffect(() => {
    if (!asked) return
    const timer = window.setTimeout(() => setExpired(count), HANDS_MS)
    return () => window.clearTimeout(timer)
  }, [asked, count])
  const showing = asked !== undefined && expired !== count
  return (
    <main className="duel-tv spy-tv">
      <section className="duel-tv__city slate">
        <Board
          size="tv"
          rows={view.board.rows}
          cols={view.board.cols}
          tiles={view.board.tiles}
          lastShift={view.lastShift}
          marks={marks}
          marked={showing ? around(view.board.tiles, view.board.cols, asked.target) : undefined}
          focus={showing ? asked.target : undefined}
          labels
        />
      </section>
      <TvSide
        code={room.code}
        slot={side}
        stickers={
          <SpyStickers
            room={room}
            view={view}
            hands={showing ? new Set(asked.hands) : undefined}
            notes={marks?.notes}
          />
        }
      >
        <p className="duel-tv__turn">{t('duel.turn', { turn: view.turn })}</p>
        {view.outcome ? (
          <SpyOutcome room={room} view={view} />
        ) : (
          <p className="duel-tv__prompt" role="status">
            {spyPromptText(t, room, view)}
          </p>
        )}
        {status && <p className="tv__status">{status}</p>}
        {!view.outcome && (
          <SpyCaseLog room={room} view={view} events={events} limit={6} publicOnly />
        )}
        {/* Once the round is over the verdict needs the room: the deck and face-up cards make way. */}
        {!view.outcome && <p className="hint">{t('duel.deck', { count: view.deckCount })}</p>}
        {!view.outcome && view.discard.length > 0 && (
          <p className="hint">
            {t('duel.faceUp')}:{' '}
            {view.discard.map((id) => suspectName(id, i18n.language)).join(', ')}
          </p>
        )}
      </TvSide>
    </main>
  )
}
