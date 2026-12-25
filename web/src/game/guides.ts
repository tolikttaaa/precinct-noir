import type { TFunction } from 'i18next'

/** One walkthrough page: its text lives in the i18n catalogs under `guide.<mode>.<id>`. */
export interface GuidePageSpec {
  readonly id: string
  /**
   * A small picture of the city, one string per row: `.` a suspect, `n` one next to you, `Y` you,
   * `K` the killer, `I` the inspector, `x` a body, `c` a cleared suspect, `>` a row on the move,
   * `S` another spy, `P` a partner, `h` a spy who raises a hand, `H` the hitman, `T` the target,
   * `C` the cat burglar, `O` a uniformed officer, `p` the plainclothes officer, `$` treasure, `o` robbed.
   */
  readonly diagram?: readonly string[]
}

/** Each mode's "How to play" pages, in order. The server accepts up to 20 pages for the board. */
export const GUIDES: Readonly<Record<string, readonly GuidePageSpec[]>> = {
  killer_inspector: [
    { id: 'crowd', diagram: ['.....', '.K...', '.....', '...I.', '.....'] },
    { id: 'secret' },
    { id: 'first', diagram: ['.....', '.xK..', '.....', '.....', '.....'] },
    { id: 'near', diagram: ['.....', '.nnn.', '.nYn.', '.nnn.', '.....'] },
    { id: 'shift', diagram: ['.....', '.....', '>>>>>', '.....', '.....'] },
    { id: 'killer', diagram: ['.....', '.nnn.', '.nKx.', '.nnn.', '.....'] },
    { id: 'inspector', diagram: ['.....', '.nnn.', '.nIn.', '.nnn.', '....c'] },
    { id: 'collapse', diagram: ['x....', '..x..', '.x...', '....x', '...x.'] },
    { id: 'win' },
  ],
  spy_games: [
    { id: 'ring', diagram: ['S....', '...S.', '.Y...', '....S', '..S..'] },
    { id: 'secret' },
    { id: 'near', diagram: ['.....', '.nnn.', '.nYn.', '.nnn.', '.....'] },
    { id: 'catch', diagram: ['.....', '.....', '.YS..', '.....', '.....'] },
    { id: 'trophy', diagram: ['.....', '.....', '.Yx..', '.....', '...S.'] },
    { id: 'interrogate', diagram: ['.....', '.hnn.', 'Ynnh.', '.nnn.', '..S..'] },
    { id: 'agencies', diagram: ['.....', '.Y.P.', '.....', '.S..S', '.....'] },
    { id: 'shift', diagram: ['.....', '.....', '>>>>>', '.....', '.....'] },
    { id: 'collapse', diagram: ['x....', '..x..', '.x...', '....x', '...x.'] },
    { id: 'win' },
  ],
  hitman_sleuth: [
    { id: 'contract', diagram: ['.....', '.H...', '.....', '...Y.', '.....'] },
    { id: 'secret' },
    { id: 'list', diagram: ['.....', '.....', '..T..', '.....', '.....'] },
    { id: 'near', diagram: ['.....', '.nnn.', '.nYn.', '.nnn.', '.....'] },
    { id: 'kill', diagram: ['.....', '.nnn.', '.nHT.', '.nnn.', '.....'] },
    { id: 'escape', diagram: ['.....', '.c...', '.....', '...H.', '.....'] },
    { id: 'sleuth', diagram: ['.....', '.nnn.', '.nYn.', '.nnn.', '....c'] },
    { id: 'cover', diagram: ['.....', '.....', '.Hx..', '.....', '.....'] },
    { id: 'shift', diagram: ['.....', '.....', '>>>>>', '.....', '.....'] },
    { id: 'win' },
  ],
  master_thief: [
    { id: 'heist', diagram: ['$$$$$', '$$$$$', '$$C$$', '$$$$$', '$$$$$'] },
    { id: 'secret' },
    { id: 'officers', diagram: ['O....', '.....', '..p..', '.....', '....O'] },
    { id: 'near', diagram: ['.....', '.nnn.', '.nYn.', '.nnn.', '.....'] },
    { id: 'steal', diagram: ['$$$$$', '$oo$$', '$$Co$', '$$$$$', '$$$$$'] },
    { id: 'disguise' },
    { id: 'accuse', diagram: ['O....', '.....', '..p..', '.....', '....O'] },
    { id: 'swear', diagram: ['O....', '.....', '..O..', '.....', '.....'] },
    { id: 'shift', diagram: ['.....', '.....', '>>>>>', '.....', '.....'] },
    { id: 'win' },
  ],
}

/** Whether a mode has a walkthrough. */
export function hasGuide(mode: string): boolean {
  return GUIDES[mode] !== undefined
}

// Page texts are looked up by mode and page id, so their keys are built at run time.
type PageKey = 'guide.killer_inspector.crowd.title'

export function guideText(t: TFunction, mode: string, id: string, part: 'title' | 'body'): string {
  return t(`guide.${mode}.${id}.${part}` as PageKey)
}
