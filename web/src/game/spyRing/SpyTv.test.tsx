import { act, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { SpyRingEvent, SpyRingView } from '../../protocol/generated'
import { member, roomView, spyView } from '../../test/fixtures'
import { HANDS_MS, SpyTv } from './SpyTv'
import { logLine } from '../../test/queries'

const room = roomView({
  status: 'in_game',
  round: 1,
  members: [member(1, 'Ann'), member(2, 'Bob'), member(3, 'Cy'), member(4, 'Di')],
  seats: [1, 2, 3, 4],
})

const teams: Partial<SpyRingView> = {
  teamPlay: true,
  sides: [
    { seats: [0, 2], trophies: [13] },
    { seats: [1, 3], trophies: [] },
  ],
  order: [0, 1, 2, 3],
  trophiesToWin: 3,
}

function tv(view: SpyRingView, events: SpyRingEvent[] = [], status?: string) {
  const ui = (e: SpyRingEvent[]) => (
    <SpyTv room={room} spy={{ view, legal: [], events: e }} status={status} />
  )
  const { rerender } = render(ui(events))
  return { update: (e: SpyRingEvent[]) => rerender(ui(e)) }
}

const marked = () => document.querySelectorAll('.board__cell[data-marked]')

describe('SpyTv', () => {
  afterEach(() => vi.useRealTimers())

  it('shows the city, the agencies with their trophies, the prompt and the public log', () => {
    tv(
      spyView({
        ...teams,
        discard: [3],
        lastShift: { line: { axis: 'row', index: 1 }, by: 1, length: 5 },
      }),
      [
        { t: 'your_identity', card: 12 },
        { t: 'nobody', seat: 1, target: 7 },
      ],
      'Waiting',
    )
    expect(screen.getByRole('group', { name: 'The city' })).toBeInTheDocument()
    // Each agency is a card with its spies' notes on it, in shades of its colour. Its score sits in its
    // head, under the code name, so it shows even when the cards pile up.
    const cards = [...document.querySelectorAll('.spy-notes > li')]
    expect(cards.map((li) => li.textContent)).toEqual([
      'Black OrchidTrophies: 1 of 3AnnCyGus',
      'Grey FedoraTrophies: 0 of 3BobDi',
    ])
    expect(cards.every((li) => li.classList.contains('spy-notes__file'))).toBe(true)
    expect(cards.map((li) => li.querySelector('[data-head]')!.className)).toEqual([
      'spy-sides__trophies',
      'spy-sides__trophies',
    ])
    const spies = [...document.querySelectorAll<HTMLElement>('.spy-notes__spy')]
    expect(spies.map((li) => li.textContent)).toEqual(['Ann', 'Cy', 'Bob', 'Di'])
    expect(spies[1].style.getPropertyValue('--note')).toBe('#ff8a3d')
    expect(screen.getByText('1 of 3')).toBeInTheDocument()
    expect(document.querySelector('.spy-sides__caught')).toHaveTextContent('Gus')
    expect(document.querySelectorAll('.spy-sides__stroke[data-done]')).toHaveLength(1)
    expect(screen.getByText('Ann').closest('li')).toHaveAttribute('data-moving')
    expect(screen.getByRole('status')).toHaveTextContent('Ann to move.')
    expect(
      screen.getByText(logLine('Bob tried to catch Duke. Nobody answered.')),
    ).toBeInTheDocument()
    // In the log Bob's name is highlighted in his note's colour: first of the cool agency, blue.
    expect(document.querySelector<HTMLElement>('.log-mark')!.style.getPropertyValue('--seat')).toBe(
      '#3e9bff',
    )
    expect(screen.queryByText('You are Gloria.')).toBeNull()
    expect(screen.getByText('22 cards left in the deck')).toBeInTheDocument()
    expect(screen.getByText('Face up: Bruno')).toBeInTheDocument()
    expect(screen.getByText('Waiting')).toBeInTheDocument()
    expect(document.querySelector('.spy-notes')).toHaveAttribute('data-teams')
  })

  it('lists lone spies without agency names', () => {
    tv(spyView())
    expect(screen.queryByText('Black Orchid')).toBeNull()
    expect(screen.getAllByText('0 of 4')).toHaveLength(3)
    expect(document.querySelector('.spy-notes')).not.toHaveAttribute('data-teams')
    // Alone, each spy's note carries their own trophies, in its head under the name.
    expect(document.querySelectorAll('.spy-notes__file')).toHaveLength(0)
    const first = document.querySelector('.spy-notes > li')!
    expect(first.textContent).toBe('AnnTrophies: 0 of 4')
    expect(first.querySelectorAll('[data-head]')).toHaveLength(1)
    expect(first.querySelector('[data-head]')).toHaveClass('spy-sides__trophies')
  })

  it('outlines the interrogated square and marks raised hands, for a few seconds', () => {
    vi.useFakeTimers()
    const asked: SpyRingEvent = { t: 'interrogated', seat: 0, target: 12, hands: [0, 3] }
    const { update } = tv(spyView(teams), [asked, { t: 'turn_started', seat: 1, turn: 4 }])
    expect(marked()).toHaveLength(9)
    // One bright frame around the whole 3×3 square (labels take the first row and column), and the suspect
    // asked about framed on its own.
    const area = document.querySelector<HTMLElement>('.board__area')!
    expect(area.style.gridRow).toBe('3 / 6')
    expect(area.style.gridColumn).toBe('3 / 6')
    expect(document.querySelectorAll('.board__cell[data-focus]')).toHaveLength(1)
    expect(
      within(document.querySelector('.spy-notes') as HTMLElement)
        .getByText('Ann')
        .closest('li'),
    ).toHaveAttribute('data-hand')
    expect(
      within(document.querySelector('.spy-notes') as HTMLElement)
        .getByText('Di')
        .closest('li'),
    ).toHaveTextContent('Hand up')
    expect(screen.getByText('Bob').closest('li')).not.toHaveAttribute('data-hand')
    act(() => vi.advanceTimersByTime(HANDS_MS))
    expect(marked()).toHaveLength(0)
    expect(document.querySelector('.board__area')).toBeNull()
    expect(document.querySelector('.board__cell[data-focus]')).toBeNull()
    expect(screen.queryByText('Hand up')).toBeNull()
    // The next move clears the marks at once; a new interrogation brings them back.
    update([asked, { t: 'shifted', seat: 1, line: { axis: 'row', index: 0 }, by: 1 }])
    expect(marked()).toHaveLength(0)
    update([{ t: 'interrogated', seat: 1, target: 0, hands: [1] }])
    expect(marked()).toHaveLength(4)
    // In the corner the area is only 2×2.
    expect(document.querySelector<HTMLElement>('.board__area')!.style.gridRow).toBe('2 / 4')
  })

  it('ends with the verdict and who everyone was, without the log', () => {
    tv(
      spyView({
        ...teams,
        pending: undefined,
        outcome: { winners: [0, 2], reason: 'trophies' },
        reveal: { identities: [12, 0, 13, 24] },
      }),
      [{ t: 'nobody', seat: 1, target: 7 }],
    )
    expect(screen.getByText('Black Orchid wins: Ann, Cy')).toBeInTheDocument()
    expect(screen.getByText('Reached 3 trophies.')).toBeInTheDocument()
    expect(document.querySelectorAll('.reveal__seat')).toHaveLength(4)
    expect(screen.queryByRole('status')).toBeNull()
    expect(screen.queryByText('Bob tried to catch Duke. Nobody answered.')).toBeNull()
  })
})
