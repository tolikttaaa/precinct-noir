/** One note in the column, as measured. */
export interface NoteSize {
  /** Its height as laid out (transforms aside). */
  readonly height: number
  /** How far down it its head reaches (the name, and the score where there is one); 0 if it has none. */
  readonly head: number
  /** Whose turn it is (in a team game, the agency's card holding them): it lies on top, whole. */
  readonly mover: boolean
  /** How much taller it is drawn than laid out (a mover's scale); 0 for the rest. */
  readonly growth: number
}

/** The least of a note left showing above the next when even the heads must give way. */
export const MIN_SHOW = 20

/**
 * How far each note slides up over the one before it so a column of notes fits [room] pixels, one number
 * per note after the first (negative: pushed down, to clear a grown mover).
 *
 * In turn, as evenly as each step allows: the paper below the heads goes; then, if the heads alone overrun,
 * the heads of all but the mover, down to [MIN_SHOW] of each; then the mover's. Nothing ever slides up past
 * the top of the note before it, so no note leaves the folder's top; past that the column overruns at the
 * bottom.
 *
 * A mover grows from its top when first, from its bottom when last and from its middle otherwise (as
 * index.css turns it), and its growth is kept clear of its neighbours.
 */
export function coversOf(notes: readonly NoteSize[], gap: number, room: number): number[] {
  const count = notes.length - 1
  if (count < 1) return []
  // How far a mover grows past its top (never the first's) and past its bottom (never the last's).
  const up = (i: number) => (i === count ? notes[i].growth : notes[i].growth / 2)
  const down = (i: number) => (i === 0 ? notes[i].growth : notes[i].growth / 2)
  // For the note after each one: the least it may slide (negative: pushed down, so a grown mover clears
  // its neighbour), the most that spares the heads, and the most at all.
  const lo: number[] = []
  const hi: number[] = []
  const hard: number[] = []
  for (let i = 0; i < count; i++) {
    const note = notes[i]
    // A mover keeps its grown bottom clear; any other note keeps its head clear of the next note's top,
    // which reaches higher when that note is a grown mover.
    const spare = note.mover ? gap - down(i) : note.height + gap - note.head - up(i + 1)
    // At least MIN_SHOW of the note stays in sight, even under a mover grown past its head.
    const strip = note.height + gap - MIN_SHOW - up(i + 1)
    const low = Math.min(0, spare, strip)
    const most = Math.max(low, strip)
    lo.push(low)
    hi.push(Math.max(low, Math.min(spare, most)))
    hard.push(most)
  }
  const total = notes.reduce((sum, n) => sum + n.height, 0) + gap * count
  const covers = [...lo]
  let need = total - room - lo.reduce((sum, c) => sum + c, 0)
  const all = covers.map((_, i) => i)
  const others = all.filter((i) => !notes[i].mover)
  const movers = all.filter((i) => notes[i].mover)
  for (const [which, cap] of [
    [all, hi],
    [others, hard],
    [movers, hard],
  ] as const) {
    if (need <= 0) break
    need -= fill(covers, cap, which, need)
  }
  return covers
}

/** Raises [covers] at [which] toward [cap] by [need] in all, as evenly as the caps allow; returns how much. */
function fill(
  covers: number[],
  cap: readonly number[],
  which: readonly number[],
  need: number,
): number {
  const room = which.map((i) => Math.max(0, cap[i] - covers[i]))
  let left = need
  let open = which.length
  let level = Infinity
  for (const r of [...room].sort((a, b) => a - b)) {
    if (r * open >= left) {
      level = left / open
      break
    }
    left -= r
    open -= 1
  }
  let given = 0
  which.forEach((i, n) => {
    const add = Math.min(room[n], level)
    covers[i] += add
    given += add
  })
  return given
}
