import { useId, type CSSProperties, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Stamp } from '../../components/Stamp'
import type { RoomView, SpyRingEvent, SpyRingView } from '../../protocol/generated'
import { seatName } from '../shadowDuel/moves'
import { seatColor } from '../seatColors'
import { Marked } from '../Marked'
import { SuspectCard } from '../SuspectCard'
import { suspectName } from '../suspects'
import { agencyName, spyCaseLog, spyWinner } from './text'

interface SidesProps {
  readonly room: RoomView
  readonly view: SpyRingView
  /** Seats that raised a hand at the last interrogation. */
  readonly hands?: ReadonlySet<number>
  /** The viewer's own seat, marked "you". */
  readonly you?: number
  /** An observer's extra lines on each spy (see ObserverMarks). */
  readonly notes?: (seat: number) => ReactNode
}

/**
 * Who plays with whom and how many trophies each side holds. In a team game every agency has a ribbon in
 * its colour and its code name; alone, every spy is their own line. Who is who stays secret.
 */
export function SpySides({ room, view, hands, you, notes }: SidesProps) {
  const { t, i18n } = useTranslation()
  const moving = view.outcome === undefined ? view.pending?.actor : undefined
  return (
    <ul className="spy-sides" data-teams={view.teamPlay || undefined}>
      {view.sides.map((side, i) => (
        <li
          key={side.seats.join('-')}
          className="spy-sides__side"
          style={
            {
              '--agency': `var(--agency-${i})`,
              // Alone, a spy's note wears their own colour; an agency's, the agency's.
              ...(view.teamPlay ? {} : { '--note': seatColor(side.seats[0]) }),
            } as CSSProperties
          }
        >
          {view.teamPlay && <p className="spy-sides__agency">{agencyName(t, i)}</p>}
          <ul className="spy-sides__members">
            {side.seats.map((seat) => (
              <li
                key={seat}
                className="spy-sides__member"
                data-moving={seat === moving || undefined}
                data-hand={hands?.has(seat) || undefined}
              >
                <span className="spy-sides__name">{seatName(room, seat)}</span>
                {seat === you && <span className="spy-sides__you">{t('spy.you')}</span>}
                {hands?.has(seat) && <span className="spy-sides__hand">{t('spy.handUp')}</span>}
                {notes?.(seat)}
              </li>
            ))}
          </ul>
          <p className="spy-sides__trophies">
            <span className="visually-hidden">{t('spy.trophies')}: </span>
            {t('spy.trophiesOf', { count: side.trophies.length, goal: view.trophiesToWin })}
          </p>
          <div className="spy-sides__tally" aria-hidden="true">
            {Array.from({ length: view.trophiesToWin }, (_, n) => (
              <span
                key={n}
                className="spy-sides__stroke"
                data-done={n < side.trophies.length || undefined}
              />
            ))}
          </div>
          {side.trophies.length > 0 && (
            <p className="hint spy-sides__caught">
              {side.trophies.map((id) => suspectName(id, i18n.language)).join(', ')}
            </p>
          )}
        </li>
      ))}
    </ul>
  )
}

interface LogProps {
  readonly room: RoomView
  readonly events: readonly SpyRingEvent[]
  readonly limit: number
  readonly publicOnly?: boolean
}

/** The case log, newest first. */
export function SpyCaseLog({ room, events, limit, publicOnly = false }: LogProps) {
  const { t, i18n } = useTranslation()
  const titleId = useId()
  const lines = spyCaseLog(t, i18n.language, room, events, limit, publicOnly)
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
              <Marked room={room} text={line} />
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}

/** How the game ended, and who every spy really was at the end. */
export function SpyOutcome({ room, view }: { room: RoomView; view: SpyRingView }) {
  const { t } = useTranslation()
  return (
    <section className="outcome" aria-labelledby="outcome-title">
      <h2 id="outcome-title" className="outcome__title">
        <Stamp>{t('game.over')}</Stamp>{' '}
        <span className="outcome__winner">{spyWinner(t, room, view)}</span>
      </h2>
      <p className="outcome__reason">{t('spy.over.reason', { goal: view.trophiesToWin })}</p>
      {view.reveal && (
        <ul className="reveal reveal--spies">
          {view.reveal.identities.map((id, seat) => (
            <li key={seat} className="reveal__seat">
              <p className="reveal__who">
                <span>{seatName(room, seat)}</span>
              </p>
              <SuspectCard id={id} />
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
