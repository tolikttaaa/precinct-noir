import { useTranslation } from 'react-i18next'
import type { RoomView } from '../../protocol/generated'
import { Board, type ObserverMarks } from '../Board'
import { TvSide, type SideSlot } from '../TvSide'
import { suspectName } from '../suspects'
import type { HitGame } from './hit'
import { HitCaseLog, HitListStrip, HitOutcome, HitSeats } from './parts'
import { hitPromptText } from './text'

/** The board screen during The Hit List: the city with the target stamped, the list, and the case log. */
export function HitTv({
  room,
  hit,
  status,
  marks,
  side,
}: {
  room: RoomView
  hit: HitGame
  status?: string
  /** What only an observer's board shows (see Board). */
  marks?: ObserverMarks
  /** Where the side panel goes instead of beside the city (the observer's folder). */
  side?: SideSlot
}) {
  const { t, i18n } = useTranslation()
  const { view, events } = hit
  return (
    <main className="duel-tv hit-tv">
      <section className="duel-tv__city slate">
        <Board
          size="tv"
          rows={view.board.rows}
          cols={view.board.cols}
          tiles={view.board.tiles}
          lastShift={view.lastShift}
          marks={marks}
          target={view.outcome ? undefined : view.target}
          labels
        />
      </section>
      <TvSide
        code={room.code}
        slot={side}
        stickers={<HitSeats room={room} view={view} notes={marks?.notes} />}
      >
        <p className="duel-tv__turn">{t('duel.turn', { turn: view.turn })}</p>
        {/* Once the round is over the verdict needs the room: the target is named, not shown. */}
        <HitListStrip view={view} compact={view.outcome !== undefined} />
        {view.outcome ? (
          <HitOutcome room={room} view={view} outcome={view.outcome} />
        ) : (
          <p className="duel-tv__prompt" role="status">
            {hitPromptText(t, room, view)}
          </p>
        )}
        {status && <p className="tv__status">{status}</p>}
        {!view.outcome && <HitCaseLog room={room} events={events} limit={6} publicOnly />}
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
