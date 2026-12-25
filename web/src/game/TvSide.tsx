import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Stickers } from './Stickers'

/**
 * Puts the TV's side panel somewhere else (the observer's folder) instead of beside the city: the sheet's
 * content and the players' notes, for the folder's edge.
 */
export type SideSlot = (side: ReactNode, stickers: ReactNode) => ReactNode

/**
 * The side panel beside the city. On the TV it's a case folder with one typed sheet, labelled with the
 * room's code, and the players stuck down its left edge as sticky notes in their colours; nobody
 * touches a TV, so its tab is only a label. Moved into the observer's folder, the notes go on its edge.
 */
export function TvSide({
  code,
  slot,
  stickers,
  children,
}: {
  code: string
  slot?: SideSlot
  /** The players, as notes stuck on the folder's edge. */
  stickers: ReactNode
  children: ReactNode
}) {
  const { t } = useTranslation()
  if (slot) return slot(children, stickers)
  return (
    <aside
      className="case-folder duel-tv__side"
      data-stickers=""
      aria-label={t('game.folder.tv', { code })}
    >
      <div className="case-folder__tabs" aria-hidden="true">
        <span className="case-folder__tab case-folder__tab--label">
          {t('game.folder.tv', { code })}
        </span>
      </div>
      <Stickers>{stickers}</Stickers>
      <div className="case-folder__sheet">{children}</div>
    </aside>
  )
}
