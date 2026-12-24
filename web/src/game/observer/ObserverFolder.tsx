import { useId, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

export type FolderTab = 'game' | 'view' | 'file'

const TABS: readonly FolderTab[] = ['game', 'view', 'file']

/**
 * The observer's case folder beside the city: manila tabs for the game (sides, turn, case log), the view
 * (whose eyes, the hints) and the file (every secret, or what one player knows). The city keeps the rest of
 * the screen, so it always fits. With the hints on, their key is stuck down the folder's left edge as one
 * sticker per player, whatever the tab.
 */
export function ObserverFolder({
  game,
  view,
  file,
  stickers,
  viewLabel,
}: {
  game: ReactNode
  view: ReactNode
  file: ReactNode
  /** Stuck down the left edge of the folder (the hints' key). */
  stickers?: ReactNode
  /** The View tab's label, saying whose eyes are on (e.g. "View: Hana"). */
  viewLabel: string
}) {
  const { t } = useTranslation()
  const [open, setOpen] = useState<FolderTab>('game')
  const id = useId()
  const label = (tab: FolderTab) => (tab === 'view' ? viewLabel : t(`observer.folder.${tab}`))
  const content = { game, view, file }[open]
  return (
    <aside className="observer-folder" data-stickers={stickers ? '' : undefined}>
      <div role="tablist" aria-label={t('observer.folder.label')} className="observer-folder__tabs">
        {TABS.map((tab) => (
          <button
            key={tab}
            id={`${id}-${tab}`}
            type="button"
            role="tab"
            aria-selected={open === tab}
            aria-controls={`${id}-sheet`}
            className="observer-folder__tab"
            onClick={() => setOpen(tab)}
          >
            {label(tab)}
          </button>
        ))}
      </div>
      <div
        id={`${id}-sheet`}
        role="tabpanel"
        aria-labelledby={`${id}-${open}`}
        className="observer-folder__sheet"
      >
        {content}
      </div>
      {stickers && <div className="observer-folder__stickers">{stickers}</div>}
    </aside>
  )
}
