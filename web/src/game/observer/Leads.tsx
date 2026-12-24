import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import type { Hunt, XraySeat } from './xray'

/** How the board shows where players could be: the rest faded for one player, or a dot per player. */
export type LeadsStyle = 'fade' | 'dots'

interface Props {
  readonly seats: readonly XraySeat[]
  /** Whose eyes the board is seen through; undefined for the whole truth. */
  readonly lens?: number
  readonly onLens: (seat: number | undefined) => void
  readonly on: boolean
  readonly onToggle: (on: boolean) => void
  readonly style: LeadsStyle
  readonly onStyle: (style: LeadsStyle) => void
  readonly hunts: readonly Hunt[]
  /** The player whose places are shown when fading. */
  readonly chosen?: number
  readonly onChoose: (seat: number) => void
}

/**
 * The observer's controls above the board: whose eyes to see it through, and whether to show where each
 * player could be, going by what the others have learned so far.
 */
export function Leads(props: Props) {
  const { seats, lens, onLens, on, onToggle, style, onStyle, hunts, chosen, onChoose } = props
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
      <div className="leads__row">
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
          <fieldset className="leads__style">
            <legend className="visually-hidden">{t('observer.leads.style')}</legend>
            {(['fade', 'dots'] as const).map((s) => (
              <label key={s} className="leads__choice">
                <input
                  type="radio"
                  name={`${id}-style`}
                  checked={style === s}
                  onChange={() => onStyle(s)}
                />
                {t(`observer.leads.${s}`)}
              </label>
            ))}
          </fieldset>
        )}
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
              {hunts.map((hunt) => {
                const label = t('observer.leads.places', {
                  name: hunt.name,
                  count: hunt.suspects.size,
                })
                return (
                  <li key={hunt.seat}>
                    {style === 'fade' ? (
                      <button
                        type="button"
                        className="leads__hunt"
                        aria-pressed={hunt.seat === chosen}
                        onClick={() => onChoose(hunt.seat)}
                      >
                        <span
                          className="leads__dot"
                          style={{ background: hunt.color }}
                          aria-hidden="true"
                        />
                        {label}
                      </button>
                    ) : (
                      <span className="leads__hunt">
                        <span
                          className="leads__dot"
                          style={{ background: hunt.color }}
                          aria-hidden="true"
                        />
                        {label}
                      </span>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
        </>
      )}
    </section>
  )
}
