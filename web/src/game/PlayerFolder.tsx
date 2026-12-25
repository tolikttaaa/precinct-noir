import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

export type PlayerSheet = 'turn' | 'case' | 'more'

const SHEETS: readonly PlayerSheet[] = ['turn', 'case', 'more']

/**
 * A player's game screen as a case folder. It has three typed sheets: the turn (the prompt, the actions,
 * then the player's file), the case (the sides, the tally, the log) and more (what each action does, how
 * to play, the room buttons), and the field (the board, or the cards to choose from). On a laptop the
 * field fills the left and the folder stands on the right, one sheet open at a time behind manila tabs.
 * On a phone the field comes first, at the top, and the sheets follow it, one under another, with the
 * tabs hidden.
 * A new decision, or the end of the round, turns the folder back to the turn sheet; the round's end also
 * brings the verdict at its top into view. The tabs move with the arrow keys, Home and End.
 */
export function PlayerFolder({
  turn,
  field,
  game,
  more,
  reset,
  over = false,
  className,
}: {
  turn: ReactNode
  field: ReactNode
  game: ReactNode
  more: ReactNode
  /** Changes when a new decision comes in; the folder then opens the turn sheet. */
  reset?: number
  /** The round is over: the verdict is on the turn sheet. */
  over?: boolean
  className?: string
}) {
  const { t } = useTranslation()
  const id = useId()
  const [open, setOpen] = useState<PlayerSheet>('turn')
  const turnRef = useRef<HTMLElement>(null)
  const tabRefs = useRef(new Map<PlayerSheet, HTMLButtonElement>())
  const key = `${reset}:${over}`
  const [seen, setSeen] = useState(key)
  if (seen !== key) {
    setSeen(key)
    setOpen('turn')
  }
  // A new decision opens the turn sheet; a keyboard user on another tab moves with it, so the arrows
  // go on from the tab that is shown.
  useEffect(() => {
    const tabs = [...tabRefs.current.values()]
    if (tabs.some((tab) => tab === document.activeElement)) tabRefs.current.get('turn')?.focus()
  }, [seen])
  // The round can end while the player reads another sheet or the board below: bring the verdict into view.
  useEffect(() => {
    if (!over) return
    const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
    // The turn sheet is always in the page, so the ref is set by the time this runs.
    const turn = turnRef.current as HTMLElement
    // On a laptop the sheet scrolls inside itself: back to its top, where the verdict is.
    turn.scrollTop = 0
    turn.scrollIntoView({ block: 'start', behavior: still ? 'auto' : 'smooth' })
  }, [over])
  const onKey = (event: KeyboardEvent) => {
    const at = SHEETS.indexOf(open)
    const next = {
      ArrowRight: SHEETS[(at + 1) % SHEETS.length],
      ArrowLeft: SHEETS[(at + SHEETS.length - 1) % SHEETS.length],
      Home: SHEETS[0],
      End: SHEETS[SHEETS.length - 1],
    }[event.key]
    if (!next) return
    event.preventDefault()
    setOpen(next)
    tabRefs.current.get(next)?.focus()
  }
  const sheet = (name: PlayerSheet, part: string, content: ReactNode) => (
    <section
      ref={name === 'turn' ? turnRef : undefined}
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
        onKeyDown={onKey}
      >
        {SHEETS.map((name) => (
          <button
            key={name}
            ref={(node) => {
              if (node) tabRefs.current.set(name, node)
            }}
            id={`${id}-${name}-tab`}
            type="button"
            role="tab"
            tabIndex={open === name ? 0 : -1}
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
