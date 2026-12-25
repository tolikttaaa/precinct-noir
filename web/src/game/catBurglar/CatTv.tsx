import { useTranslation } from 'react-i18next'
import type { RoomView } from '../../protocol/generated'
import { Board, type ObserverMarks } from '../Board'
import { TvSide, type SideSlot } from '../TvSide'
import { suspectName } from '../suspects'
import type { CatGame } from './cat'
import { CatCaseLog, CatHaul, CatOutcome, CatSeats } from './parts'
import { catPromptText } from './text'

/** The board screen during Cat Burglar: the city with its treasure and uniforms, the haul, and the case log. */
export function CatTv({
  room,
  cat,
  status,
  marks,
  side,
}: {
  room: RoomView
  cat: CatGame
  status?: string
  /** What only an observer's board shows (see Board). */
  marks?: ObserverMarks
  /** Where the side panel goes instead of beside the city (the observer's folder). */
  side?: SideSlot
}) {
  const { t, i18n } = useTranslation()
  const { view, events } = cat
  return (
    <main className="duel-tv cat-tv">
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
        stickers={<CatSeats room={room} view={view} notes={marks?.notes} />}
      >
        <p className="duel-tv__turn">{t('duel.turn', { turn: view.turn })}</p>
        <CatHaul room={room} view={view} />
        {view.outcome ? (
          <CatOutcome room={room} view={view} outcome={view.outcome} events={events} />
        ) : (
          <p className="duel-tv__prompt" role="status">
            {catPromptText(t, room, view)}
          </p>
        )}
        {status && <p className="tv__status">{status}</p>}
        {!view.outcome && <CatCaseLog room={room} events={events} limit={6} publicOnly />}
        {!view.outcome && <p className="hint">{t('duel.deck', { count: view.deckCount })}</p>}
        {!view.outcome && view.discard.length > 0 && (
          <p className="hint">
            {t('cat.dismissedList')}:{' '}
            {view.discard.map((id) => suspectName(id, i18n.language)).join(', ')}
          </p>
        )}
      </TvSide>
    </main>
  )
}
