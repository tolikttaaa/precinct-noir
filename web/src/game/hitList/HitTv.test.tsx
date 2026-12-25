import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { HitListEvent, HitListView } from '../../protocol/generated'
import { hitView, member, roomView } from '../../test/fixtures'
import { HitTv } from './HitTv'

const room = roomView({
  status: 'in_game',
  round: 1,
  members: [member(1, 'Ann'), member(2, 'Bob')],
  seats: [1, 2],
})

function tv(view: HitListView, events: HitListEvent[] = [], status?: string) {
  render(<HitTv room={room} hit={{ view, legal: [], events }} status={status} />)
}

const crosshair = () => document.querySelectorAll('.board__cell[data-target]')

describe('HitTv', () => {
  it('stamps the target on the city and shows the list, the roles, the prompt and the public log', () => {
    tv(hitView({ struck: [13, 23], discard: [3] }), [
      { t: 'your_identity', card: 12 },
      { t: 'target_revealed', target: 24, skipped: [], left: 2 },
    ])
    expect(crosshair()).toHaveLength(1)
    expect(crosshair()[0]).toHaveTextContent('Nora')
    expect(screen.getByText('The hit list')).toBeInTheDocument()
    expect(screen.getByText('Target')).toBeInTheDocument()
    expect(screen.getByRole('img', { name: '2 names to come' })).toBeInTheDocument()
    expect(document.querySelectorAll('.hit-list__back')).toHaveLength(2)
    expect(document.querySelector('.hit-list__struck')).toHaveTextContent('Crossed off: Gus, Milo')
    expect(screen.getByText('Hitman')).toBeInTheDocument()
    expect(screen.getByText('Sleuth')).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('Ann to move.')
    expect(screen.getByText('Next target: Nora. 2 names still face down.')).toBeInTheDocument()
    expect(screen.queryByText('You are Gloria.')).toBeNull()
    expect(screen.getByText('Face up: Bruno')).toBeInTheDocument()
    expect(screen.getByText('14 cards left in the deck')).toBeInTheDocument()
  })

  it('says when the list is done', () => {
    tv(hitView({ target: undefined, listCount: 0 }))
    expect(crosshair()).toHaveLength(0)
    expect(screen.getByText('No names left.')).toBeInTheDocument()
    expect(screen.queryByText('Target')).toBeNull()
    expect(screen.queryByText(/names? to come/)).toBeNull()
  })

  it('says when the target is the last name on the list', () => {
    tv(hitView({ listCount: 0 }))
    expect(screen.getByText('Target')).toBeInTheDocument()
    expect(screen.getByText('The last name on the list.')).toBeInTheDocument()
    expect(screen.queryByRole('img', { name: /to come/ })).toBeNull()
  })

  it('ends with the verdict, everyone revealed and the names never reached', () => {
    tv(
      hitView({
        pending: undefined,
        outcome: { winners: [1], reason: 'hitman_exposed' },
        reveal: {
          seats: [
            { seat: 0, role: 'hitman', identity: 12, hand: [] },
            { seat: 1, role: 'sleuth', hand: [1, 2] },
          ],
          hitList: [22, 23],
        },
      }),
      [],
      'Waiting for Ann',
    )
    expect(crosshair()).toHaveLength(0)
    expect(screen.getByText('Bob wins')).toBeInTheDocument()
    expect(screen.getByText('The sleuth exposed the hitman.')).toBeInTheDocument()
    expect(screen.getByText('Still face down: Mabel, Milo')).toBeInTheDocument()
    // The verdict needs the room: the target still face up is named in a line, not shown as a card.
    expect(document.querySelector('.hit-list__target')).toBeNull()
    expect(document.querySelector('.hit-list__line')).toHaveTextContent(/^Target: \S+/)
    expect(screen.getByText('Hand: Abe, Beatrice')).toBeInTheDocument()
    expect(screen.getByText('No identity')).toBeInTheDocument()
    expect(screen.getByText('Waiting for Ann')).toBeInTheDocument()
    expect(screen.queryByText('Case log')).toBeNull()
  })

  it('leaves out the list’s leftovers when none are left', () => {
    tv(
      hitView({
        pending: undefined,
        outcome: { winners: [0], reason: 'list_complete' },
        reveal: { seats: [{ seat: 0, role: 'hitman', identity: 12, hand: [] }], hitList: [] },
      }),
    )
    expect(screen.queryByText(/Still face down/)).toBeNull()
  })
})
