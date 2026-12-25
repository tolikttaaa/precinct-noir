import { render } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { overlapOf } from './overlap'
import { Stickers } from './Stickers'

describe('overlapOf', () => {
  it('lets notes that fit sit apart, and shares the shortfall between the gaps', () => {
    expect(overlapOf([], 10, 100)).toBe(0)
    expect(overlapOf([500], 10, 100)).toBe(0)
    expect(overlapOf([40, 40], 10, 100)).toBe(0)
    // 3 × 100 + 2 × 10 = 320 in 200: each of the two later notes slides up 60.
    expect(overlapOf([100, 100, 100], 10, 200)).toBe(60)
  })
})

/** Three notes in a list laid out as [direction], inside the folder's edge. */
function pile(direction: 'column' | 'row', rowGap = '10px') {
  const view = render(
    <Stickers>
      <ul style={{ display: 'flex', flexDirection: direction, rowGap }}>
        {[0, 1, 2].map((i) => (
          <li key={i}>Note {i}</li>
        ))}
      </ul>
    </Stickers>,
  )
  return { edge: view.container.firstElementChild as HTMLElement, unmount: view.unmount }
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
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(100)
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(200)
    const { edge, unmount } = pile('column')
    expect(edge).toHaveClass('case-folder__stickers')
    expect(edge.style.getPropertyValue('--overlap')).toBe('60px')
    // The edge and every note are watched, and let go of on the way out.
    expect(watched).toHaveLength(4)
    unmount()
    expect(disconnect).toHaveBeenCalled()
  })

  it('counts no gap when the list sets none', () => {
    vi.stubGlobal('ResizeObserver', undefined)
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(100)
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(200)
    // 3 × 100 in 200: each of the two later notes slides up 50.
    expect(pile('column', 'normal').edge.style.getPropertyValue('--overlap')).toBe('50px')
  })

  it('leaves notes in a row alone, and copes without ResizeObserver', () => {
    vi.stubGlobal('ResizeObserver', undefined)
    const { edge } = pile('row')
    expect(edge.style.getPropertyValue('--overlap')).toBe('')
  })

  it('does nothing without a list inside', () => {
    const { container } = render(<Stickers>{null}</Stickers>)
    expect((container.firstElementChild as HTMLElement).style).toHaveLength(0)
  })
})
