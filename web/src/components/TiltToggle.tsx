import { useSyncExternalStore } from 'react'
import { useTranslation } from 'react-i18next'
import { cardTiltOn, setCardTilt, subscribeCardTilt } from '../game/tiltSetting'
import './menus.css'

/** Cards at an angle or straight, on the screens that show the board: two cards in the masthead. */
export function TiltToggle() {
  const { t } = useTranslation()
  const on = useSyncExternalStore(subscribeCardTilt, cardTiltOn)
  return (
    <div className="menu menu--tilt">
      <button
        type="button"
        className="menu__button"
        aria-label={t('cardTilt')}
        title={t('cardTilt')}
        aria-pressed={on}
        onClick={() => setCardTilt(!on)}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          {on ? (
            <>
              <rect x="3.5" y="6" width="8" height="11" rx="1" transform="rotate(-9 7.5 11.5)" />
              <rect x="12.5" y="6" width="8" height="11" rx="1" transform="rotate(8 16.5 11.5)" />
            </>
          ) : (
            <>
              <rect x="3.5" y="6.5" width="8" height="11" rx="1" />
              <rect x="12.5" y="6.5" width="8" height="11" rx="1" />
            </>
          )}
        </svg>
      </button>
    </div>
  )
}
