import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import type { Hunt, XraySeat } from './xray'

interface Props {
  readonly seats: readonly XraySeat[]
  /** Whose eyes the board is seen through; undefined for the whole truth. */
  readonly lens?: number
  readonly onLens: (seat: number | undefined) => void
  readonly on: boolean
  readonly onToggle: (on: boolean) => void
  readonly hunts: readonly Hunt[]
}

/**
 * The observer's controls above the board: whose eyes to see it through, and whether to show where each
 * player could be, going by what the others have learned so far. The board then puts each player's coloured
 * dot on every card they could be on; the chips here are the key.
 */
export function Leads({ seats, lens, onLens, on, onToggle, hunts }: Props) {
  const { t } = useTranslation()
  const id = useId()
  return (
    <section className="leads slate" aria-label={t('observer.leads.controls')}>
      <div role="tablist" aria-label={t('observer.lens.label')} className="leads__tabs">
        <button
          type="button"
          role="tab"
          aria-selected={lens === undefined}
          className="leads__tab"
          onClick={() => onLens(undefined)}
        >
          {t('observer.lens.truth')}
        </button>
        {seats.map((seat) => (
          <button
            key={seat.seat}
            type="button"
            role="tab"
            aria-selected={lens === seat.seat}
            className="leads__tab"
            onClick={() => onLens(seat.seat)}
          >
            {t('observer.lens.eyes', { name: seat.name })}
          </button>
        ))}
      </div>
      <div className="field field--toggle leads__switch">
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
      {on && (
        <>
          <p className="hint leads__hint">
            {lens === undefined
              ? t('observer.leads.truthHint')
              : t('observer.leads.eyesHint', { name: seats.find((s) => s.seat === lens)?.name })}
          </p>
          {hunts.length === 0 ? (
            <p className="hint">{t('observer.leads.none')}</p>
          ) : (
            <ul className="leads__hunts" aria-label={t('observer.leads.who')}>
              {hunts.map((hunt) => (
                <li key={hunt.seat} className="leads__hunt">
                  <span
                    className="leads__dot"
                    style={{ background: hunt.color }}
                    aria-hidden="true"
                  />
                  {t('observer.leads.places', { name: hunt.name, count: hunt.suspects.size })}
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  )
}
