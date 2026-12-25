/**
 * A player's name as the case log puts it into a line, tagged with their seat, so the highlighter marks
 * exactly the names put in for players and never a word or a suspect's name that happens to match one.
 * The tags are private-use characters, read and dropped by Marked.
 */
export function seatMark(seat: number, name: string): string {
  return `\uE000${seat}\uE001${name}\uE002`
}

/** A line split into plain text and tagged player names. */
export type MarkedPart = string | { readonly seat: number; readonly name: string }

const TAG = /\uE000(\d+)\uE001([^\uE002]*)\uE002/g

export function markedParts(text: string): MarkedPart[] {
  const parts: MarkedPart[] = []
  let last = 0
  for (const match of text.matchAll(TAG)) {
    if (match.index > last) parts.push(text.slice(last, match.index))
    parts.push({ seat: Number(match[1]), name: match[2] })
    last = match.index + match[0].length
  }
  if (last < text.length) parts.push(text.slice(last))
  return parts
}
