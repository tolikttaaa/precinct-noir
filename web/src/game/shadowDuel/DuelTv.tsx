import { useTranslation } from 'react-i18next'
import type { RoomView } from '../../protocol/generated'
import { Board, type ObserverMarks } from '../Board'
import { TvSide, type SideSlot } from '../TvSide'
import { suspectName } from '../suspects'
import type { DuelGame } from './moves'
import { CaseLog, DuelSeats, KillMeter, Outcome } from './parts'
import { promptText } from './text'

/** The board screen during a Shadow Duel: the city, who's who, the tally and the case log. */
export function DuelTv({
  room,
  duel,
  status,
  marks,
  side,
}: {
  room: RoomView
  duel: DuelGame
  status?: string
  /** What only an observer's board shows (see Board). */
  marks?: ObserverMarks
  /** Where the side panel goes instead of beside the city (the observer's folder). */
  side?: SideSlot
}) {
  const { t, i18n } = useTranslation()
  const { view, events } = duel
  return (
    <main className="duel-tv">
      <section className="duel-tv__city slate">
        <Board
          size="tv"
          rows={view.board.rows}
          cols={view.board.cols}
          tiles={view.board.tiles}
          lastShift={view.lastShift}
          marks={marks}
          labels
        />
      </section>
      <TvSide
        code={room.code}
        slot={side}
        stickers={<DuelSeats room={room} view={view} notes={marks?.notes} />}
      >
        <p className="duel-tv__turn">{t('duel.turn', { turn: view.turn })}</p>
        <KillMeter view={view} />
        {view.outcome ? (
          <Outcome room={room} view={view} outcome={view.outcome} />
        ) : (
          <p className="duel-tv__prompt" role="status">
            {promptText(t, room, view)}
          </p>
        )}
        {status && <p className="tv__status">{status}</p>}
        {/* Once the case is closed, the verdict and the reveal fill the panel; the log would push off screen. */}
        {!view.outcome && <CaseLog room={room} events={events} limit={6} publicOnly />}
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
