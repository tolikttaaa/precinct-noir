import { useId, useLayoutEffect, useRef, type ReactNode } from 'react'
import { coversOf } from './overlap'

/** Paper left showing under a note's head, so the next note's tilt doesn't clip it. */
const HEAD_MARGIN = 6

/** How much taller the note whose turn it is is drawn (`scale(1.12)` in index.css). */
const MOVER_GROWTH = 0.12

/** The name written on a note: a player's, or an agency's on its card. */
const NAME = '.duel-seats__name, .spy-sides__name, .spy-notes__agency'

/**
 * The players' notes stuck down a folder's left edge. They never run off the screen: when the column is
 * taller than the folder, each note slides up over the one before it, like real notes stuck in a pile,
 * and the one under the pointer or keyboard focus (or the one whose turn it is) comes to the front whole.
 * Nothing slides under the note whose turn it is. A note never
 * covers the head of the one before it (the element marked `data-head` and everything above it: the name,
 * and the score where there is one), so every name stays readable on a TV with no pointer.
 */
export function Stickers({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const id = useId()

  useLayoutEffect(() => {
    const edge = ref.current
    const list = edge?.firstElementChild as HTMLElement | null
    if (!edge || !list) return
    const fit = () => {
      const style = getComputedStyle(list)
      const notes = [...list.children] as HTMLElement[]
      // Notes in a row (a phone) wrap instead; only a column piles up.
      if (style.flexDirection !== 'column') {
        for (const note of notes) {
          note.style.removeProperty('--cover')
          note.removeAttribute('tabindex')
          note.removeAttribute('aria-labelledby')
        }
        return
      }
      // A note in the pile can be brought to the front from the keyboard too, by focusing it; it is named
      // after the player or agency written on it.
      notes.forEach((note, i) => {
        note.tabIndex = 0
        const name = note.querySelector<HTMLElement>(NAME)
        if (!name) return
        name.id ||= `${id}-${i}`
        note.setAttribute('aria-labelledby', name.id)
      })
      const pad = getComputedStyle(edge)
      const room = edge.clientHeight - parseFloat(pad.paddingTop) - parseFloat(pad.paddingBottom)
      const heights = notes.map((note) => note.offsetHeight)
      const heads = notes.map((note, i) => {
        // The note whose turn it is (in a team game, its agency's card) lies on top of the pile, whole:
        // were the next note slid under it, its head would be hidden. So nothing slides under it.
        if (note.matches('[data-moving]') || note.querySelector('[data-moving]')) return Infinity
        const head = note.querySelector<HTMLElement>('[data-head]')
        const reach = head ? head.offsetTop + head.offsetHeight + HEAD_MARGIN : 0
        // A grown note whose turn it is reaches up over the note before it: keep that much more showing.
        const next = notes[i + 1]
        const grown = next?.matches('[data-moving]') ? next.offsetHeight * MOVER_GROWTH : 0
        return reach + grown
      })
      const covers = coversOf(heights, parseFloat(style.rowGap) || 0, room, heads)
      // Each note slides up over the one before it by that one's share.
      covers.forEach((cover, i) => notes[i + 1].style.setProperty('--cover', `${cover}px`))
    }
    fit()
    if (typeof ResizeObserver === 'undefined') return
    const watch = new ResizeObserver(fit)
    watch.observe(edge)
    for (const note of list.children) watch.observe(note)
    return () => watch.disconnect()
  })

  return (
    <div ref={ref} className="case-folder__stickers">
      {children}
    </div>
  )
}
