import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

/** Puts the TV's side panel somewhere else (the observer's folder) instead of beside the city. */
export type SideSlot = (side: ReactNode) => ReactNode

/**
 * The side panel beside the city. On the TV it's a case folder with one typed sheet, labelled with the
 * room's code; nobody touches a TV, so its tab is only a label.
 */
export function TvSide({
  code,
  slot,
  children,
}: {
  code: string
  slot?: SideSlot
  children: ReactNode
}) {
  const { t } = useTranslation()
  if (slot) return slot(children)
  return (
    <aside className="case-folder duel-tv__side" aria-label={t('game.folder.tv', { code })}>
      <div className="case-folder__tabs" aria-hidden="true">
        <span className="case-folder__tab case-folder__tab--label">
          {t('game.folder.tv', { code })}
        </span>
      </div>
      <div className="case-folder__sheet">{children}</div>
    </aside>
  )
}
