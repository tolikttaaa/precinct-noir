import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { CatBurglarEvent, CatBurglarView } from '../../protocol/generated'
import { catView, member, roomView } from '../../test/fixtures'
import { logLine } from '../../test/queries'
import { CatTv } from './CatTv'

const room = roomView({
  status: 'in_game',
  round: 1,
  members: [member(1, 'Ann'), member(2, 'Bob')],
  seats: [1, 2],
})

function tv(view: CatBurglarView, events: CatBurglarEvent[] = [], status?: string) {
  render(<CatTv room={room} cat={{ view, legal: [], events }} status={status} />)
}

const reveal: CatBurglarView['reveal'] = {
  seats: [
    { seat: 0, role: 'thief', identity: 12, hand: [6, 18] },
    { seat: 1, role: 'chief', identity: 2, hand: [] },
  ],
}

describe('CatTv', () => {
  it('shows the treasure, the uniforms, the haul, the roles, the prompt and the public log', () => {
    tv(catView({ discard: [9] }), [
      { t: 'your_identity', card: 12 },
      { t: 'stole', seat: 0, from: 5, stolen: 3 },
    ])
    expect(document.querySelectorAll('.board__treasure')).toHaveLength(22)
    expect(screen.getAllByRole('img', { name: 'Officer in uniform' })).toHaveLength(2)
    expect(document.querySelectorAll('.board__cell[data-officer]')).toHaveLength(2)
    expect(document.querySelector('.cat-haul__count')).toHaveTextContent('3 of 25')
    expect(document.querySelectorAll('.cat-haul__bag[data-stolen]')).toHaveLength(3)
    expect(screen.getByText('Cat burglar')).toBeInTheDocument()
    expect(screen.getByText('Police chief')).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('Ann to move.')
    expect(
      screen.getByText(logLine('The cat burglar robbed Calvin. 3 treasures stolen.')),
    ).toBeInTheDocument()
    expect(screen.queryByText('You are Gloria.')).toBeNull()
    expect(screen.getByText('Sent home: Elmer')).toBeInTheDocument()
    expect(screen.getByText('17 cards left in the deck')).toBeInTheDocument()
    expect(screen.queryByText(/match/i)).toBeNull()
  })

  it('tells the match so far', () => {
    tv(catView({ matchPlay: true, game: 1 }))
    expect(screen.getByText('A match of two games: this is the first.')).toBeInTheDocument()
  })

  it('in the second game of a match, says what the first Thief stole', () => {
    tv(catView({ matchPlay: true, game: 2, firstGame: { thief: 1, stolen: 9 } }))
    expect(screen.getByText('Game 2 of 2. In game 1, Bob stole 9 treasures.')).toBeInTheDocument()
  })

  it('ends with the verdict and everyone revealed', () => {
    const outcome = { winners: [1], reason: 'thief_caught' }
    tv(catView({ pending: undefined, outcome, reveal }), [
      { t: 'game_over', outcome, game: outcome, reveal },
    ])
    expect(screen.getByText('Bob wins')).toBeInTheDocument()
    expect(screen.getByText('The police chief caught the cat burglar.')).toBeInTheDocument()
    expect(screen.getByText('Plainclothes officer')).toBeInTheDocument()
    expect(screen.getByText('Spare disguises: Dorothy, Josephine')).toBeInTheDocument()
    expect(screen.queryByText('17 cards left in the deck')).toBeNull()
  })

  it('ends a match with both hauls, and a draw when they match', () => {
    const game = { winners: [0], reason: 'all_stolen' }
    const won = { winners: [0], reason: 'match_won' }
    tv(catView({ pending: undefined, outcome: won, reveal, matchPlay: true, game: 2 }), [
      { t: 'game_over', outcome: won, game, reveal, hauls: [25, 9] },
    ])
    expect(screen.getByText('Match over')).toBeInTheDocument()
    expect(screen.getByText('Over both games, they stole more.')).toBeInTheDocument()
    expect(
      screen.getByText('The cat burglar stole every treasure in the city.'),
    ).toBeInTheDocument()
    expect(screen.getByText('Ann stole 25 treasures.')).toBeInTheDocument()
    expect(screen.getByText('Bob stole 9 treasures.')).toBeInTheDocument()
  })

  it('calls equal hauls a draw', () => {
    const game = { winners: [1], reason: 'thief_caught' }
    const drawn = { winners: [], reason: 'match_drawn' }
    tv(catView({ pending: undefined, outcome: drawn, matchPlay: true, game: 2 }), [
      { t: 'game_over', outcome: drawn, game, reveal, hauls: [1, 1] },
    ])
    expect(screen.getByText('A draw')).toBeInTheDocument()
    expect(screen.getByText('Both stole the same amount.')).toBeInTheDocument()
    expect(screen.getByText('Ann stole 1 treasure.')).toBeInTheDocument()
  })

  it('shows the room’s status line once over', () => {
    const outcome = { winners: [0], reason: 'all_stolen' }
    tv(catView({ pending: undefined, outcome }), [], 'Waiting for Ann to play again.')
    expect(screen.getByText('Waiting for Ann to play again.')).toBeInTheDocument()
    expect(
      screen.getByText('The cat burglar stole every treasure in the city.'),
    ).toBeInTheDocument()
  })
})
