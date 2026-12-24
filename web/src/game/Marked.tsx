import type { CSSProperties, ReactNode } from 'react'
import type { RoomView } from '../protocol/generated'
import { seatColor } from './seatColors'
import { seatName } from './shadowDuel/moves'

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/**
 * A line of the case log with every player's name run over with a highlighter in their colour, the same
 * colour as their sticky note. The words are untouched, so the line reads the same without colour.
 */
export function Marked({ room, text }: { room: RoomView; text: string }): ReactNode {
  const names = new Map<string, number>()
  room.seats.forEach((_, seat) => {
    const name = seatName(room, seat)
    if (name !== '?' && name.trim() !== '' && !names.has(name)) names.set(name, seat)
  })
  if (names.size === 0) return text
  // Longest first, so "Ann" never takes the start of "Anna"; a name counts only as a whole word.
  const alternatives = [...names.keys()].sort((a, b) => b.length - a.length).map(escape)
  const pattern = new RegExp(
    `(?<![\\p{L}\\p{N}])(${alternatives.join('|')})(?![\\p{L}\\p{N}])`,
    'gu',
  )
  const parts: ReactNode[] = []
  let last = 0
  for (const match of text.matchAll(pattern)) {
    const at = match.index
    if (at > last) parts.push(text.slice(last, at))
    const seat = names.get(match[0]) as number
    parts.push(
      <mark key={at} className="log-mark" style={{ '--seat': seatColor(seat) } as CSSProperties}>
        {match[0]}
      </mark>,
    )
    last = at + match[0].length
  }
  if (parts.length === 0) return text
  if (last < text.length) parts.push(text.slice(last))
  return parts
}
