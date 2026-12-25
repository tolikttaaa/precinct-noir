import { useLayoutEffect, useRef, type ReactNode } from 'react'
import { overlapOf } from './overlap'

/**
 * The players' notes stuck down a folder's left edge. They never run off the screen: when the column is
 * taller than the folder, each note slides up over the one before it, like real notes stuck in a pile,
 * and the one under the pointer (or the one whose turn it is) comes to the front whole.
 */
export function Stickers({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    const edge = ref.current
    const list = edge?.firstElementChild as HTMLElement | null
    if (!edge || !list) return
    const fit = () => {
      const style = getComputedStyle(list)
      // Notes in a row (a phone) wrap instead; only a column piles up.
      if (style.flexDirection !== 'column') {
        edge.style.removeProperty('--overlap')
        return
      }
      const pad = getComputedStyle(edge)
      const room = edge.clientHeight - parseFloat(pad.paddingTop) - parseFloat(pad.paddingBottom)
      const heights = [...list.children].map((note) => (note as HTMLElement).offsetHeight)
      const overlap = overlapOf(heights, parseFloat(style.rowGap) || 0, room)
      edge.style.setProperty('--overlap', `${overlap}px`)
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
