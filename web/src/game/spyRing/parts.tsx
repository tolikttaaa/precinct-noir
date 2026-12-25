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
import { agencyColor, spyNoteColor } from './colors'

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
 * On a player's phone: who plays with whom and how many trophies each side holds. In a team game every agency has a ribbon in
 * its colour and its code name; alone, every spy is their own line. Who is who stays secret.
 */
export function SpySides({ room, view, you }: Omit<SidesProps, 'notes' | 'hands'>) {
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
              '--agency': agencyColor(view, i),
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
              >
                <span className="spy-sides__name">{seatName(room, seat)}</span>
                {seat === you && <span className="spy-sides__you">{t('spy.you')}</span>}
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

/**
 * The spies on the folder's edge (the TV and the watch page): one sticky note per spy. Alone, a spy's note
 * wears their own colour and carries their trophies. In a team game each agency is a bigger manila card
 * sticking out past the edge, its code name and trophies on it and its spies' notes stuck on it, in
 * colours of the agency's family (see colors.ts).
 */
export function SpyStickers({ room, view, hands, notes }: Omit<SidesProps, 'you'>) {
  const { t, i18n } = useTranslation()
  const moving = view.outcome === undefined ? view.pending?.actor : undefined
  // The score sits in the note's head, under the name, so it still shows when the notes pile up; its
  // tally strokes and the suspects caught may go under the next note.
  const score = (trophies: readonly number[]) => (
    <>
      <p className="spy-sides__trophies" data-head="">
        <span className="visually-hidden">{t('spy.trophies')}: </span>
        {t('spy.trophiesOf', { count: trophies.length, goal: view.trophiesToWin })}
      </p>
      <div className="spy-sides__tally" aria-hidden="true">
        {Array.from({ length: view.trophiesToWin }, (_, n) => (
          <span
            key={n}
            className="spy-sides__stroke"
            data-done={n < trophies.length || undefined}
          />
        ))}
      </div>
    </>
  )
  const caught = (trophies: readonly number[]) =>
    trophies.length > 0 && (
      <p className="hint spy-sides__caught">
        {trophies.map((id) => suspectName(id, i18n.language)).join(', ')}
      </p>
    )
  const spy = (seat: number, note: string, trophies?: readonly number[]) => (
    <li
      key={seat}
      className="spy-notes__spy"
      data-note={seat}
      data-moving={seat === moving || undefined}
      data-hand={hands?.has(seat) || undefined}
      style={{ '--note': note } as CSSProperties}
    >
      <span className="spy-sides__name" data-head={trophies ? undefined : ''}>
        {seatName(room, seat)}
      </span>
      {trophies && score(trophies)}
      {hands?.has(seat) && <span className="spy-sides__hand">{t('spy.handUp')}</span>}
      {notes?.(seat)}
      {trophies && caught(trophies)}
    </li>
  )
  return (
    <ul className="spy-notes" data-teams={view.teamPlay || undefined}>
      {view.sides.flatMap((side, i) =>
        view.teamPlay
          ? [
              <li
                key={`agency-${i}`}
                className="spy-notes__file"
                data-note={`agency-${i}`}
                style={{ '--agency': agencyColor(view, i) } as CSSProperties}
              >
                <p className="spy-notes__agency">{agencyName(t, i)}</p>
                {score(side.trophies)}
                <ul className="spy-notes__team">
                  {side.seats.map((seat) => spy(seat, spyNoteColor(view, seat)))}
                </ul>
                {caught(side.trophies)}
              </li>,
            ]
          : side.seats.map((seat) => spy(seat, spyNoteColor(view, seat), side.trophies)),
      )}
    </ul>
  )
}

interface LogProps {
  readonly room: RoomView
  /** For the colour of each spy's note, which their name is highlighted in. */
  readonly view: SpyRingView
  readonly events: readonly SpyRingEvent[]
  readonly limit: number
  readonly publicOnly?: boolean
}

/** The case log, newest first. */
export function SpyCaseLog({ room, view, events, limit, publicOnly = false }: LogProps) {
  const { t, i18n } = useTranslation()
  const titleId = useId()
  const lines = spyCaseLog(t, i18n.language, room, events, limit, publicOnly, true)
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
              <Marked text={line} color={(seat) => spyNoteColor(view, seat)} />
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
                <span
                  className="reveal__name log-mark"
                  style={{ '--seat': spyNoteColor(view, seat) } as CSSProperties}
                >
                  {seatName(room, seat)}
                </span>
              </p>
              <SuspectCard id={id} />
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
