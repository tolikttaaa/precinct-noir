import type { ReactNode } from 'react'

/** Puts the TV's side panel somewhere else: the observer files it under a folder tab. */
export type SideSlot = (side: ReactNode) => ReactNode

/** The column beside the city on a TV board: the sides, whose turn it is and the case log. */
export function TvSide({ slot, children }: { slot?: SideSlot; children: ReactNode }) {
  return slot ? slot(children) : <aside className="duel-tv__side slate">{children}</aside>
}
