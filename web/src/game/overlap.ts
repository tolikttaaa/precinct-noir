/**
 * How far each note must slide up over the one before it so a column of notes fits [room] pixels: one
 * number per note after the first, all none while they fit.
 *
 * [heads] are how far down each note its head reaches (the name, and the score where there is one). The
 * shortfall goes first to the notes with the most paper under their head, so no note's head is covered
 * while the heads can all show. When they can't, staying on the screen wins: the heads share what is still
 * missing.
 */
export function coversOf(
  heights: readonly number[],
  gap: number,
  room: number,
  heads: readonly number[],
): number[] {
  const gaps = heights.length - 1
  if (gaps < 1) return []
  const total = heights.reduce((sum, h) => sum + h, 0) + gap * gaps
  const short = total - room
  if (short <= 0) return Array<number>(gaps).fill(0)
  // A note may be covered down to its head; the last note has nothing sliding over it.
  const free = heights.slice(0, -1).map((h, i) => Math.max(0, h + gap - (heads[i] ?? 0)))
  const allFree = free.reduce((sum, f) => sum + f, 0)
  if (allFree < short) {
    // Even the heads overrun: all the free paper goes, and the heads share what is still missing. A note
    // that is all head (the one whose turn it is) never gives way, unless every note is like it.
    const yielding = heads.slice(0, -1).filter((h) => h !== Infinity).length
    const more = Math.ceil((short - allFree) / (yielding || gaps))
    return free.map((f, i) => (heads[i] === Infinity && yielding > 0 ? f : f + more))
  }
  // Fill evenly up to a level, each note only as far as its free paper allows.
  let left = short
  let open = gaps
  let level = 0
  for (const f of [...free].sort((a, b) => a - b)) {
    // The last note left takes all that is left, whatever the rounding of the sums before.
    if (f * open >= left || open === 1) {
      level = Math.ceil(left / open)
      break
    }
    left -= f
    open -= 1
  }
  return free.map((f) => Math.min(f, level))
}
