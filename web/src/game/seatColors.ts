/**
 * One colour per seat, the same on every screen: a player's sticky note on the TV and the players'
 * screens, and their dots and sticker on the watch page. Colours are never the only cue: names are
 * always written beside them.
 */
export const SEAT_COLORS = [
  '#e5484d',
  '#3e9bff',
  '#f5c542',
  '#46c27a',
  '#c47cff',
  '#ff8a3d',
  '#2fd4d4',
  '#ff6fb5',
  '#a8b46a',
] as const

/** The colour of a seat (seats past the palette wrap round). */
export function seatColor(seat: number): string {
  return SEAT_COLORS[seat % SEAT_COLORS.length]
}
