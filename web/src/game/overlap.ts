/**
 * How far each note must slide up over the one before it so a column of notes fits [room] pixels: none
 * while they fit, else the shortfall shared between the gaps.
 */
export function overlapOf(heights: readonly number[], gap: number, room: number): number {
  if (heights.length < 2) return 0
  const total = heights.reduce((sum, h) => sum + h, 0) + gap * (heights.length - 1)
  return Math.max(0, Math.ceil((total - room) / (heights.length - 1)))
}
