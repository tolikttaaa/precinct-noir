import { useId, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

export type PlayerSheet = 'turn' | 'case' | 'more'

const SHEETS: readonly PlayerSheet[] = ['turn', 'case', 'more']

/**
 * A player's game screen as a case folder. It has three typed sheets: the turn (the prompt, the player's
 * file and the actions), the case (the sides, the tally, the log) and more (what each action does, how
 * to play, the room buttons), and the field (the board, or the cards to choose from). On a laptop the
 * field fills the left and the folder stands on the right, one sheet open at a time behind manila tabs.
 * On a phone the field comes first, at the top, and the sheets follow it, one under another, with the
 * tabs hidden.
 * A new decision turns the folder back to the turn sheet.
 */
export function PlayerFolder({
  turn,
  field,
  game,
  more,
  reset,
  className,
}: {
  turn: ReactNode
  field: ReactNode
  game: ReactNode
  more: ReactNode
  /** Changes when a new decision comes in; the folder then opens the turn sheet. */
  reset?: number
  className?: string
}) {
  const { t } = useTranslation()
  const id = useId()
  const [open, setOpen] = useState<PlayerSheet>('turn')
  const [seen, setSeen] = useState(reset)
  if (seen !== reset) {
    setSeen(reset)
    setOpen('turn')
  }
  const sheet = (name: PlayerSheet, part: string, content: ReactNode) => (
    <section
      id={`${id}-${name}`}
      role="tabpanel"
      aria-labelledby={`${id}-${name}-tab`}
      className={`case-folder__sheet ${part}`}
      data-shut={open !== name || undefined}
      data-label={t(`game.folder.${name}`)}
    >
      {content}
    </section>
  )
  return (
    <main className={`room duel-phone${className ? ` ${className}` : ''}`}>
      <div
        role="tablist"
        aria-label={t('game.folder.label')}
        className="case-folder__tabs duel-phone__tabs"
      >
        {SHEETS.map((name) => (
          <button
            key={name}
            id={`${id}-${name}-tab`}
            type="button"
            role="tab"
            aria-selected={open === name}
            aria-controls={`${id}-${name}`}
            className="case-folder__tab"
            onClick={() => setOpen(name)}
          >
            {t(`game.folder.${name}`)}
          </button>
        ))}
      </div>
      <div className="duel-phone__field">{field}</div>
      {sheet('turn', 'duel-phone__top', turn)}
      {sheet('case', 'duel-phone__rest', game)}
      {sheet('more', 'duel-phone__more', more)}
    </main>
  )
}
