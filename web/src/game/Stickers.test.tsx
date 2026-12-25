import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { coversOf } from './overlap'
import { Stickers } from './Stickers'

describe('coversOf', () => {
  it('lets notes that fit sit apart', () => {
    expect(coversOf([], 10, 100, [])).toEqual([])
    expect(coversOf([500], 10, 100, [50])).toEqual([])
    expect(coversOf([40, 40], 10, 100, [20, 20])).toEqual([0])
  })

  it('shares the shortfall evenly between notes alike', () => {
    // 3 × 100 + 2 × 10 = 320 in 200: each of the two later notes slides up 60.
    expect(coversOf([100, 100, 100], 10, 200, [30, 30, 30])).toEqual([60, 60])
  })

  it('covers the notes with the most paper under their head first, never a head while the heads fit', () => {
    // 320 in 220. The first note's head reaches 90 down: only 100 + 10 - 90 = 20 of it may be covered,
    // so the second note, its head 30 down, takes the other 80, all it has.
    expect(coversOf([100, 100, 100], 10, 220, [90, 30, 30])).toEqual([20, 80])
    // A note without a head may be covered whole; the last note's head is never covered anyway.
    expect(coversOf([100, 100, 100], 10, 200, [90])).toEqual([20, 100])
  })

  it('keeps the notes on the screen even when the heads alone overrun it', () => {
    // Only 20 + 20 may be covered, but 120 must be: the heads give way, evenly.
    expect(coversOf([100, 100, 100], 10, 200, [90, 90, 90])).toEqual([60, 60])
    // Only 20 + 60 may be covered: all of it goes, and each head gives up 20 of the 40 still missing.
    expect(coversOf([100, 100, 100], 10, 200, [90, 50, 90])).toEqual([40, 80])
  })

  it('never slides a note under the one whose turn it is, even when the heads overrun', () => {
    // Only 24 may be covered of the first and none of the mover, but 90 must be: the first gives it all.
    expect(coversOf([100, 100, 100], 10, 230, [86, Infinity, 86])).toEqual([90, 0])
    // Every note is a mover: staying on the screen still wins.
    expect(coversOf([100, 100], 10, 100, [Infinity, 0])).toEqual([110])
  })

  it('never loses the shortfall to rounding with a fractional gap', () => {
    const covers = coversOf([81, 72, 72, 72, 72, 72, 72, 72, 72], 14.4, 480, Array(9).fill(51))
    const total = 81 + 8 * 72 + 8 * 14.4 - covers.reduce((sum, c) => sum + c, 0)
    expect(total).toBeLessThanOrEqual(480)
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
    // 100 + 10 - 86 = 24 of it; the third (over a note with no marked head) slides up the other 96.
    expect(covers()).toEqual(['', '24px', '96px'])
    // The edge and every note are watched, and let go of on the way out.
    expect(watched).toHaveLength(4)
    unmount()
    expect(disconnect).toHaveBeenCalled()
  })

  it('slides nothing under the note whose turn it is, or the agency card holding it', () => {
    vi.stubGlobal('ResizeObserver', undefined)
    measure(300)
    // 320 in 300: the middle note is moving, so the last note stays clear of it and the second takes all 20.
    expect(pile('column', '10px', 1).covers()).toEqual(['', '20px', '0px'])
    cleanup()
    expect(pile('column', '10px', 1, true).covers()).toEqual(['', '20px', '0px'])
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
