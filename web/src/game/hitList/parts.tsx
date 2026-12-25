import { useId, type CSSProperties, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Stamp } from '../../components/Stamp'
import type { HitListEvent, HitListView, RoomView } from '../../protocol/generated'
import { seatName } from '../shadowDuel/moves'
import { seatColor } from '../seatColors'
import { Marked } from '../Marked'
import { SuspectCard } from '../SuspectCard'
import { suspectName } from '../suspects'
import { hitCaseLog, hitReason } from './text'

/** Who plays which side, and whose move it is. Roles are public in The Hit List. */
export function HitSeats({
  room,
  view,
  notes,
}: {
  room: RoomView
  view: HitListView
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
          <Stamp tone={s.role === 'hitman' ? 'red' : 'blue'}>{t(`hit.role.${s.role}`)}</Stamp>
          <span className="duel-seats__name" data-head="">
            {seatName(room, s.seat)}
          </span>
          {notes?.(s.seat)}
        </li>
      ))}
    </ul>
  )
}

/**
 * The hit list: the current target face up, the cards still to come face down, and the names already
 * crossed off. Nobody sees the face-down cards here, the Hitman included. [compact] names the target in a
 * line instead of showing its card, so the verdict under it fits the TV's sheet.
 */
export function HitListStrip({ view, compact = false }: { view: HitListView; compact?: boolean }) {
  const { t, i18n } = useTranslation()
  const titleId = useId()
  return (
    <section className="hit-list" aria-labelledby={titleId}>
      <h2 id={titleId} className="section-title section-title--minor">
        {t('hit.list.title')}
      </h2>
      {view.target === undefined ? (
        <p className="hint">{t('hit.list.done')}</p>
      ) : compact ? (
        <p className="hit-list__line">
          {t('hit.list.target')}: {suspectName(view.target, i18n.language)}
        </p>
      ) : (
        <div className="hit-list__cards">
          <div className="hit-list__target">
            <span className="hit-list__label">{t('hit.list.target')}</span>
            <SuspectCard id={view.target} />
          </div>
          {view.listCount > 0 ? (
            <div
              className="hit-list__down"
              role="img"
              aria-label={t('hit.list.left', { count: view.listCount })}
            >
              {Array.from({ length: view.listCount }, (_, i) => (
                <span key={i} className="hit-list__back" aria-hidden="true" />
              ))}
              <span className="hit-list__count" aria-hidden="true">
                {t('hit.list.left', { count: view.listCount })}
              </span>
            </div>
          ) : (
            <p className="hint">{t('hit.list.last')}</p>
          )}
        </div>
      )}
      {view.struck.length > 0 && (
        <p className="hit-list__struck">
          {t('hit.list.struck')}:{' '}
          {view.struck.map((id, i) => (
            <s key={id}>
              {suspectName(id, i18n.language)}
              {i < view.struck.length - 1 ? ', ' : ''}
            </s>
          ))}
        </p>
      )}
    </section>
  )
}

interface LogProps {
  readonly room: RoomView
  readonly events: readonly HitListEvent[]
  readonly limit: number
  /** Leave out this device's private draws (they stay in the player's file). */
  readonly publicOnly?: boolean
}

/** The case log, newest first. */
export function HitCaseLog({ room, events, limit, publicOnly = false }: LogProps) {
  const { t, i18n } = useTranslation()
  const titleId = useId()
  const lines = hitCaseLog(t, i18n.language, room, events, limit, publicOnly, true)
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
  readonly view: HitListView
  readonly outcome: NonNullable<HitListView['outcome']>
}

/** How the game ended, who everyone really was, and the list cards that never came up. */
export function HitOutcome({ room, view, outcome }: OutcomeProps) {
  const { t, i18n } = useTranslation()
  const names = (ids: readonly number[]) =>
    ids.map((id) => suspectName(id, i18n.language)).join(', ')
  const winners = outcome.winners.map((seat) => seatName(room, seat)).join(', ')
  return (
    <section className="outcome" aria-labelledby="outcome-title">
      <h2 id="outcome-title" className="outcome__title">
        <Stamp>{t('game.over')}</Stamp>{' '}
        <span className="outcome__winner">{t('duel.over.winner', { name: winners })}</span>
      </h2>
      <p className="outcome__reason">{hitReason(t, outcome.reason)}</p>
      {view.reveal && (
        <>
          <ul className="reveal">
            {view.reveal.seats.map((s) => (
              <li key={s.seat} className="reveal__seat">
                <p className="reveal__who">
                  <Stamp tone={s.role === 'hitman' ? 'red' : 'blue'}>
                    {t(`hit.role.${s.role}`)}
                  </Stamp>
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
                  <SuspectCard id={s.identity} />
                )}
                {s.hand.length > 0 && (
                  <p className="hint">
                    {t('duel.over.hand')}: {names(s.hand)}
                  </p>
                )}
              </li>
            ))}
          </ul>
          {view.reveal.hitList.length > 0 && (
            <p className="hint">
              {t('hit.over.rest')}: {names(view.reveal.hitList)}
            </p>
          )}
        </>
      )}
    </section>
  )
}
