import { useId, type CSSProperties, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Stamp } from '../../components/Stamp'
import type { CatBurglarEvent, CatBurglarView, RoomView } from '../../protocol/generated'
import { seatName } from '../shadowDuel/moves'
import { seatColor } from '../seatColors'
import { Marked } from '../Marked'
import { SuspectCard } from '../SuspectCard'
import { suspectName } from '../suspects'
import { catCaseLog, catReason } from './text'

const tone = (role: string) => (role === 'thief' ? 'red' : 'blue')

/** Who plays which side, and whose move it is. Roles are public in Cat Burglar. */
export function CatSeats({
  room,
  view,
  notes,
}: {
  room: RoomView
  view: CatBurglarView
  /** An observer's extra lines on each note (see ObserverMarks). */
  notes?: (seat: number) => ReactNode
}) {
  const { t } = useTranslation()
  const moving = view.outcome === undefined ? view.pending?.actor : undefined
  return (
    <ul className="duel-seats">
      {view.seats.map((s) => (
        <li
          key={s.seat}
          className="duel-seats__seat"
          data-note={s.seat}
          data-moving={s.seat === moving || undefined}
          style={{ '--note': seatColor(s.seat) } as CSSProperties}
        >
          <Stamp tone={tone(s.role)}>{t(`cat.role.${s.role}`)}</Stamp>
          <span className="duel-seats__name" data-head="">
            {seatName(room, s.seat)}
          </span>
          {notes?.(s.seat)}
        </li>
      ))}
    </ul>
  )
}

/** The Thief's haul: a count, a bag for every treasure still out there, and the match so far. */
export function CatHaul({ room, view }: { room: RoomView; view: CatBurglarView }) {
  const { t } = useTranslation()
  const titleId = useId()
  return (
    <section className="cat-haul" aria-labelledby={titleId}>
      <h2 id={titleId} className="section-title section-title--minor">
        {t('cat.haul.title')}
      </h2>
      <p className="cat-haul__count">
        {view.stolen} <small>{t('cat.haul.of', { count: view.treasureTotal })}</small>
      </p>
      <span className="cat-haul__bags" aria-hidden="true">
        {Array.from({ length: view.treasureTotal }, (_, i) => (
          <span key={i} className="cat-haul__bag" data-stolen={i < view.stolen || undefined} />
        ))}
      </span>
      {view.game !== undefined && (
        <p className="cat-haul__match hint">
          {view.firstGame
            ? t('cat.haul.firstGame', {
                name: seatName(room, view.firstGame.thief),
                count: view.firstGame.stolen,
              })
            : t('cat.haul.matchStart')}
        </p>
      )}
    </section>
  )
}

interface LogProps {
  readonly room: RoomView
  readonly events: readonly CatBurglarEvent[]
  readonly limit: number
  /** Leave out this device's private draws (they stay in the player's file). */
  readonly publicOnly?: boolean
}

/** The case log, newest first. */
export function CatCaseLog({ room, events, limit, publicOnly = false }: LogProps) {
  const { t, i18n } = useTranslation()
  const titleId = useId()
  const lines = catCaseLog(t, i18n.language, room, events, limit, publicOnly, true)
  return (
    <section className="case-log" aria-labelledby={titleId}>
      <h2 id={titleId} className="section-title section-title--minor">
        {t('duel.log.title')}
      </h2>
      {lines.length === 0 ? (
        <p className="hint">{t('duel.log.empty')}</p>
      ) : (
        <ol className="case-log__lines">
          {lines.map((line, i) => (
            <li key={`${events.length}-${i}`}>
              <Marked text={line} />
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}

interface OutcomeProps {
  readonly room: RoomView
  readonly view: CatBurglarView
  readonly outcome: NonNullable<CatBurglarView['outcome']>
  readonly events: readonly CatBurglarEvent[]
}

/** How the game (and, in match play, the match) ended, and who everyone really was. */
export function CatOutcome({ room, view, outcome, events }: OutcomeProps) {
  const { t, i18n } = useTranslation()
  const over = events.findLast((e) => e.t === 'game_over')
  const game = over?.t === 'game_over' ? over.game : outcome
  const hauls = over?.t === 'game_over' ? over.hauls : undefined
  const winners = outcome.winners.map((seat) => seatName(room, seat)).join(', ')
  const matchOver = outcome.reason === 'match_won' || outcome.reason === 'match_drawn'
  return (
    <section className="outcome" aria-labelledby="outcome-title">
      <h2 id="outcome-title" className="outcome__title">
        <Stamp>{t(matchOver ? 'cat.over.match' : 'game.over')}</Stamp>{' '}
        <span className="outcome__winner">
          {winners ? t('duel.over.winner', { name: winners }) : t('cat.over.draw')}
        </span>
      </h2>
      {matchOver && <p className="outcome__reason">{catReason(t, outcome.reason)}</p>}
      <p className="outcome__reason">{catReason(t, game.reason)}</p>
      {hauls && (
        <ul className="cat-hauls">
          {hauls.map((count, seat) => (
            <li key={seat}>{t('cat.over.haul', { name: seatName(room, seat), count })}</li>
          ))}
        </ul>
      )}
      {view.reveal && (
        <ul className="reveal">
          {view.reveal.seats.map((s) => (
            <li key={s.seat} className="reveal__seat">
              <p className="reveal__who">
                <Stamp tone={tone(s.role)}>{t(`cat.role.${s.role}`)}</Stamp>
                <span
                  className="reveal__name log-mark"
                  style={{ '--seat': seatColor(s.seat) } as CSSProperties}
                >
                  {seatName(room, s.seat)}
                </span>
              </p>
              {s.identity === undefined ? (
                <p className="hint">{t('duel.over.noIdentity')}</p>
              ) : (
                <>
                  {s.role === 'chief' && <p className="hint">{t('cat.over.officer')}</p>}
                  <SuspectCard id={s.identity} />
                </>
              )}
              {s.hand.length > 0 && (
                <p className="hint">
                  {t(s.role === 'thief' ? 'cat.over.disguises' : 'duel.over.hand')}:{' '}
                  {s.hand.map((id) => suspectName(id, i18n.language)).join(', ')}
                </p>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
