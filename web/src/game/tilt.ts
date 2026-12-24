/**
 * How far a suspect's card leans on the board, from -1 (fully left) to 1 (fully right). CSS multiplies it
 * by `--card-tilt-max`, so the angle can be tuned there. It comes from the id alone, so a card keeps its
 * lean wherever it moves and whoever looks: neighbours on the roster lean quite differently (the id
 * times the golden ratio, wrapped).
 */
export function tiltOf(id: number): number {
  const spread = Math.imul(id + 1, 0x9e3779b1) >>> 0
  return Math.round((spread / 0xffffffff) * 2000 - 1000) / 1000
}
