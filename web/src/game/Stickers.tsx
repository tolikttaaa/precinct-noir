import { useLayoutEffect, useRef, type ReactNode } from 'react'
import { coversOf } from './overlap'

/** Paper left showing under a note's head, so the next note's tilt doesn't clip it. */
const HEAD_MARGIN = 6

/**
 * The players' notes stuck down a folder's left edge. They never run off the screen: when the column is
 * taller than the folder, each note slides up over the one before it, like real notes stuck in a pile,
 * and the one under the pointer (or the one whose turn it is) comes to the front whole. A note never
 * covers the head of the one before it (the element marked `data-head` and everything above it: the name,
 * and the score where there is one), so every name stays readable on a TV with no pointer.
 */
export function Stickers({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    const edge = ref.current
    const list = edge?.firstElementChild as HTMLElement | null
    if (!edge || !list) return
    const fit = () => {
      const style = getComputedStyle(list)
      const notes = [...list.children] as HTMLElement[]
      // Notes in a row (a phone) wrap instead; only a column piles up.
      if (style.flexDirection !== 'column') {
        for (const note of notes) note.style.removeProperty('--cover')
        return
      }
      const pad = getComputedStyle(edge)
      const room = edge.clientHeight - parseFloat(pad.paddingTop) - parseFloat(pad.paddingBottom)
      const heights = notes.map((note) => note.offsetHeight)
      const heads = notes.map((note) => {
        // The note whose turn it is lies on top of the pile, whole: were the next note slid under it, its
        // head would be hidden. So nothing slides under it, as if it were all head.
        if (note.hasAttribute('data-moving')) return Infinity
        const head = note.querySelector<HTMLElement>('[data-head]')
        return head ? head.offsetTop + head.offsetHeight + HEAD_MARGIN : 0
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
