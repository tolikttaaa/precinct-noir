import type { CSSProperties, ReactNode } from 'react'
import { markedParts } from './seatMark'
import { seatColor } from './seatColors'

/**
 * A line of the case log with every player's name run over with a highlighter in their colour, the same
 * colour as their sticky note. Only the names the log put in for players are marked (see seatMark); the
 * words are untouched, so the line reads the same without colour.
 */
export function Marked({
  text,
  color = seatColor,
}: {
  text: string
  /** The colour of a seat's note (Spy Ring teams deal colours by agency). */
  color?: (seat: number) => string
}): ReactNode {
  return markedParts(text).map((part, i) =>
    typeof part === 'string' ? (
      part
    ) : (
      <mark key={i} className="log-mark" style={{ '--seat': color(part.seat) } as CSSProperties}>
        {part.name}
      </mark>
    ),
  )
}
