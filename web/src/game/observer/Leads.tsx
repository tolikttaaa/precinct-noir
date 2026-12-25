import { useId, type CSSProperties, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { Hunt, XraySeat } from './xray'

interface ViewProps {
  readonly seats: readonly XraySeat[]
  /** Whose eyes the board is seen through; undefined for the whole truth. */
  readonly lens?: number
  readonly onLens: (seat: number | undefined) => void
  readonly on: boolean
  readonly onToggle: (on: boolean) => void
  /** The hints' key, under the switch while the hints are on. */
  readonly children?: ReactNode
}

/**
 * The "View" sheet of the observer's folder: whose eyes to see the board through, and whether to show where
 * each player could be, going by what the others have learned so far.
 */
export function ViewSheet({ seats, lens, onLens, on, onToggle, children }: ViewProps) {
  const { t } = useTranslation()
  const id = useId()
  const choices: { seat?: number; label: string }[] = [
    { label: t('observer.lens.truth') },
    ...seats.map((s) => ({ seat: s.seat, label: t('observer.lens.eyes', { name: s.name }) })),
  ]
  return (
    <div className="view-sheet">
      <div className="field field--toggle">
        <input
          id={`${id}-on`}
          type="checkbox"
          role="switch"
          checked={on}
          onChange={(e) => onToggle(e.target.checked)}
        />
        <label className="field__label" htmlFor={`${id}-on`}>
          {t('observer.leads.toggle')}
        </label>
      </div>
      <p className="hint">
        {lens === undefined
          ? t('observer.leads.truthHint')
          : t('observer.leads.eyesHint', { name: seats.find((s) => s.seat === lens)?.name })}
      </p>
      {children}
      <h3 className="section-title section-title--minor">{t('observer.lens.label')}</h3>
      <ul className="view-sheet__lenses">
        {choices.map((choice) => (
          <li key={choice.seat ?? 'truth'}>
            <button
              type="button"
              className="view-sheet__lens"
              aria-pressed={lens === choice.seat}
              onClick={() => onLens(choice.seat)}
            >
              {choice.label}
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** The key to the dots on the board: each hunted player's colour, name and how many places they could be. */
export function LeadsKey({ hunts }: { hunts: readonly Hunt[] }) {
  const { t } = useTranslation()
  if (hunts.length === 0) return <p className="leads-key__note">{t('observer.leads.none')}</p>
  return (
    <ul className="leads-key" aria-label={t('observer.leads.who')}>
      {hunts.map((hunt) => (
        <li
          key={hunt.seat}
          className="leads-key__sticker"
          style={{ '--seat': hunt.color } as CSSProperties}
        >
          <span className="leads-key__dot" aria-hidden="true" />
          <strong>{hunt.name}</strong>
          <span>{t('observer.leads.count', { count: hunt.suspects.size })}</span>
        </li>
      ))}
    </ul>
  )
}
