import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { coversOf, type NoteSize } from './overlap'
import { Stickers } from './Stickers'

/** A note [height] tall with its head [head] down; a mover grown by [growth]. */
const n = (height: number, head: number, mover = false, growth = 0): NoteSize => ({
  height,
  head,
  mover,
  growth,
})

describe('coversOf', () => {
  it('lets notes that fit sit apart', () => {
    expect(coversOf([], 10, 100)).toEqual([])
    expect(coversOf([n(500, 50)], 10, 100)).toEqual([])
    expect(coversOf([n(40, 20), n(40, 20)], 10, 100)).toEqual([0])
  })

  it('shares the shortfall evenly between notes alike', () => {
    // 3 × 100 + 2 × 10 = 320 in 200: each of the two later notes slides up 60.
    expect(coversOf([n(100, 30), n(100, 30), n(100, 30)], 10, 200)).toEqual([60, 60])
  })

  it('covers the paper under the heads first, never a head while the heads fit', () => {
    // 320 in 220. Only 100 + 10 - 90 = 20 of the first may be covered: the second gives the other 80.
    expect(coversOf([n(100, 90), n(100, 30), n(100, 30)], 10, 220)).toEqual([20, 80])
  })

  it('lets the heads give way evenly when even they overrun, keeping some of each note', () => {
    // Only 20 + 20 is free paper, but 120 must go: the heads give 40 each, short of 110 - 20 = 90.
    expect(coversOf([n(100, 90), n(100, 90), n(100, 90)], 10, 200)).toEqual([60, 60])
    // Never past the top of the note before: 160 can't go, 90 does and the column runs over.
    expect(coversOf([n(100, 50), n(100, 50)], 10, 50)).toEqual([90])
  })

  it('never slides a note under the one whose turn it is, until nothing else can give', () => {
    // 90 must go: the first note gives its 24 of paper and the empty gap under the mover its 10; then
    // the first note's head the other 56. Nothing goes under the mover itself.
    expect(coversOf([n(100, 86), n(100, 0, true), n(100, 86)], 10, 230)).toEqual([80, 10])
    // The gap under a mover goes before any head: every head stays whole here.
    const agencies = coversOf([n(300, 60), n(300, 60, true), n(300, 60)], 14.4, 664.4)
    expect(agencies[0]).toBeCloseTo(250)
    expect(agencies[1]).toBeCloseTo(14.4)
    // 400 must go: the first gives all it may (290, keeping 20 showing), then the mover the other 100.
    // No note starts above the one before it.
    expect(coversOf([n(300, 60), n(300, 0, true), n(300, 60)], 10, 520)).toEqual([290, 110])
  })

  it('never shows less than a strip of a note, even one without a head', () => {
    expect(coversOf([n(100, 0), n(100, 0)], 10, 100)).toEqual([90])
    // A mover grown 60 up over a 40 note: it is pushed down 30, so 20 of it still shows.
    expect(coversOf([n(40, 0), n(500, 40, true, 60)], 10, 600)).toEqual([-30])
  })

  it('keeps a grown mover clear of its neighbours, on the side it grows', () => {
    // Last and grown 31.2 up, more than the 15.4 below the head before it and the gap: pushed down 15.8.
    expect(coversOf([n(80, 79), n(260, 40, true, 31.2)], 14.4, 500)[0]).toBeCloseTo(-15.8)
    // First, it grows down 24 into a gap of 10: the next note is pushed down 14.
    expect(coversOf([n(200, 40, true, 24), n(100, 30)], 10, 1000)).toEqual([-14])
    // In the middle it grows 6 each way: 2 more than a gap of 4 below it.
    expect(coversOf([n(100, 30), n(100, 30, true, 12), n(100, 30)], 4, 1000)).toEqual([0, -2])
    // Last, it grows up 12 over the note before, which may then be covered only 110 - 30 - 12 = 68.
    // 140 must go: that note gives 68, the first the other 72.
    expect(coversOf([n(100, 30), n(100, 30), n(100, 30, true, 12)], 10, 180)).toEqual([72, 68])
  })

  it('never loses the shortfall to rounding with a fractional gap', () => {
    const notes = [n(81, 51), ...Array.from({ length: 8 }, () => n(72, 51))]
    const covers = coversOf(notes, 14.4, 480)
    const total = 81 + 8 * 72 + 8 * 14.4 - covers.reduce((sum, c) => sum + c, 0)
    expect(total).toBeCloseTo(480)
    expect(covers.every((c) => c > 0)).toBe(true)
  })
})

/** Three notes in a list laid out as [direction], inside the folder's edge, each with a marked head. */
function pile(direction: 'column' | 'row', rowGap = '10px', moving?: number, nested = false) {
  const notes = () => (
    <Stickers>
      <ul style={{ display: 'flex', flexDirection: direction, rowGap }}>
        {[0, 1, 2].map((i) => (
          <li key={i} data-moving={(i === moving && !nested) || undefined}>
            <span data-head={i === 0 ? '' : undefined}>Note {i}</span>
            {i === moving && nested && <span data-moving="">Spy</span>}
          </li>
        ))}
      </ul>
    </Stickers>
  )
  const view = render(notes())
  const edge = view.container.firstElementChild as HTMLElement
  const covers = () =>
    [...edge.querySelectorAll('li')].map((li) => li.style.getPropertyValue('--cover'))
  return { edge, covers, again: () => view.rerender(notes()), unmount: view.unmount }
}

/** Notes 100 high in a folder edge [room] high; heads (the spans) 60 high from 20 down. */
function measure(room: number) {
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (
    this: HTMLElement,
  ) {
    return this.tagName === 'SPAN' ? 60 : 100
  })
  vi.spyOn(HTMLElement.prototype, 'offsetTop', 'get').mockReturnValue(20)
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(room)
}

describe('Stickers', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('piles the notes up when the folder is too short, and watches for changes', () => {
    const watched: Element[] = []
    const disconnect = vi.fn()
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe(target: Element) {
          watched.push(target)
        }
        disconnect = disconnect
      },
    )
    measure(200)
    const { edge, covers, unmount } = pile('column')
    expect(edge).toHaveClass('case-folder__stickers')
    // 320 in 200. The first note's head reaches 20 + 60 + 6 = 86 down, so the second note may cover only
    // 100 + 10 - 86 = 24 of it; the third (over a note with no marked head) all but 20 of the second,
    // 90. The 6 still missing comes off the first note's head.
    expect(covers()).toEqual(['', '30px', '90px'])
    // The edge and every note are watched, and let go of on the way out.
    expect(watched).toHaveLength(4)
    unmount()
    expect(disconnect).toHaveBeenCalled()
  })

  it('slides nothing under the note whose turn it is, or the agency card holding it', () => {
    vi.stubGlobal('ResizeObserver', undefined)
    measure(300)
    // 320 in 300, the middle note moving. Grown 12, 6 each way: the last note may close the gap under it
    // only to 6 (cover 4), and the first may be covered only 24 - 6 = 18. 16 and 4 make the 20.
    expect(pile('column', '10px', 1).covers()).toEqual(['', '16px', '4px'])
    cleanup()
    // An agency's card holding the mover doesn't grow: the gap under it closes, 10 and 10.
    expect(pile('column', '10px', 1, true).covers()).toEqual(['', '10px', '10px'])
  })

  it('lets every note in the pile be focused, and none in a row', () => {
    vi.stubGlobal('ResizeObserver', undefined)
    const column = pile('column')
    expect([...column.edge.querySelectorAll('li')].map((li) => li.tabIndex)).toEqual([0, 0, 0])
    cleanup()
    const row = pile('row')
    row.edge.querySelectorAll('li')[0].tabIndex = 0
    row.again()
    expect(row.edge.querySelectorAll('[tabindex]')).toHaveLength(0)
  })

  it('keeps more of the note before a grown mover showing, and names each note after its player', () => {
    vi.stubGlobal('ResizeObserver', undefined)
    measure(290)
    const { container } = render(
      <Stickers>
        <ul style={{ display: 'flex', flexDirection: 'column', rowGap: '10px' }}>
          {['Ann', 'Bob', 'Cy'].map((name, i) => (
            <li key={name} data-moving={i === 2 || undefined}>
              <span className="duel-seats__name" data-head="">
                {name}
              </span>
            </li>
          ))}
        </ul>
      </Stickers>,
    )
    const notes = [...container.querySelectorAll<HTMLElement>('li')]
    // 320 in 290. Ann may be covered 110 - 86 = 24; Bob, under the mover that grows 12% of 100 over
    // him, only 12: Ann gives 18, Bob 12.
    expect(notes.map((li) => li.style.getPropertyValue('--cover'))).toEqual(['', '18px', '12px'])
    expect(notes.map((li) => li.getAttribute('aria-labelledby') !== null)).toEqual([
      true,
      true,
      true,
    ])
    expect(screen.getByRole('listitem', { name: 'Bob' })).toBe(notes[1])
  })

  it('counts no gap when the list sets none', () => {
    vi.stubGlobal('ResizeObserver', undefined)
    measure(250)
    // 300 in 250: the second note covers 14 of the first (up to its head), the third the other 36.
    expect(pile('column', 'normal').covers()).toEqual(['', '14px', '36px'])
  })

  it('leaves notes in a row alone, and copes without ResizeObserver', () => {
    vi.stubGlobal('ResizeObserver', undefined)
    const { edge, covers, again } = pile('row')
    // A note left slid up from when the notes stood in a column lies flat again.
    edge.querySelectorAll('li')[1].style.setProperty('--cover', '9px')
    again()
    expect(covers()).toEqual(['', '', ''])
  })

  it('does nothing without a list inside', () => {
    const { container } = render(<Stickers>{null}</Stickers>)
    expect((container.firstElementChild as HTMLElement).style).toHaveLength(0)
  })
})
