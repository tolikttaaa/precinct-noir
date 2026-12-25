import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { member, roomView, spyView } from '../../test/fixtures'
import { SpySides } from './parts'

const room = roomView({
  status: 'in_game',
  round: 1,
  members: [member(1, 'Ann'), member(2, 'Bob'), member(3, 'Cy'), member(4, 'Di')],
  seats: [1, 2, 3, 4],
})

describe('SpySides', () => {
  it('shows each agency with its spies, its trophies and whom it caught, and marks you', () => {
    render(
      <SpySides
        room={room}
        you={2}
        view={spyView({
          teamPlay: true,
          sides: [
            { seats: [0, 2], trophies: [13] },
            { seats: [1, 3], trophies: [] },
          ],
          trophiesToWin: 3,
        })}
      />,
    )
    const orchid = screen.getByText('Black Orchid').closest('li')
    expect(orchid).toHaveTextContent('Black OrchidAnnCyyouTrophies: 1 of 3Gus')
    expect(screen.getByText('Grey Fedora').closest('li')).toHaveTextContent('BobDi')
    expect(document.querySelectorAll('.spy-sides__caught')).toHaveLength(1)
  })
})
