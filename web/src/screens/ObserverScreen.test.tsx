import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { suspectName } from '../game/suspects'
import { loadCredentials, saveCredentials } from '../net/credentials'
import { FakeWebSocket } from '../test/fakeWebSocket'
import {
  duelView,
  hitView,
  json,
  push,
  roomView,
  serve,
  shadowDuel,
  spyView,
  stubFetch,
} from '../test/fixtures'
import { ObserverScreen } from './ObserverScreen'

const observer = { role: 'observer' } as const
const name = (id: number) => suspectName(id, 'en')

describe('ObserverScreen', () => {
  beforeEach(() => {
    vi.stubGlobal('WebSocket', FakeWebSocket)
  })

  it('asks before watching, says why it can’t, and keeps the token once let in', async () => {
    let allowed = false
    stubFetch({
      'GET /api/modes': () => json(200, [shadowDuel]),
      'POST /api/rooms/BKTR/observers': () =>
        allowed ? json(201, { observerToken: 'o' }) : json(403, { error: 'observers_off' }),
    })
    render(<ObserverScreen code="BKTR" />)
    expect(screen.getByRole('heading', { name: 'Watch room BKTR' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Watch' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Room BKTR isn’t letting observers in. The VIP can switch it on.',
    )

    allowed = true
    fireEvent.click(screen.getByRole('button', { name: 'Watch' }))
    expect(await screen.findByRole('status')).toHaveTextContent('Connecting…')
    expect(loadCredentials('BKTR', 'observer')).toEqual({ token: 'o', clientSeq: 0 })
    const ws = serve(observer, {
      t: 'room',
      room: roomView({ observersAllowed: true, watching: 1 }),
    })
    expect(ws.sent[0]).toEqual({ t: 'hello', room: 'BKTR', token: 'o' })
    expect(screen.getByText('1 observer watching')).toBeInTheDocument()
    expect(screen.getByText('Waiting for the next game to start.')).toBeInTheDocument()
    expect(await screen.findByText('Ann')).toBeInTheDocument()
  })

  it('waits between games, with how the last one ended', () => {
    stubFetch({ 'GET /api/modes': () => json(500, {}) })
    saveCredentials('BKTR', 'observer', { token: 'o', clientSeq: 0 })
    render(<ObserverScreen code="BKTR" />)
    serve(observer, {
      t: 'room',
      room: roomView({ status: 'finished', round: 1, lastResult: { round: 1, kind: 'finished' } }),
    })
    expect(screen.getByText('The game is over.')).toBeInTheDocument()
    expect(screen.getByText('Waiting for the next game to start.')).toBeInTheDocument()
  })

  it('shows a duel with every secret: tags on the board, hands, the deck and the private lines', () => {
    stubFetch({ 'GET /api/modes': () => json(200, [shadowDuel]) })
    saveCredentials('BKTR', 'observer', { token: 'o', clientSeq: 0 })
    render(<ObserverScreen code="BKTR" />)
    const deck = Array.from({ length: 10 }, (_, i) => 13 + i)
    serve(
      observer,
      {
        t: 'room',
        room: roomView({ status: 'in_game', round: 1, seats: [1, 2], watching: 2 }),
      },
      {
        t: 'game',
        round: 1,
        mode: 'killer_inspector',
        view: duelView({
          xray: {
            seats: [
              { seat: 0, role: 'killer', identity: 6, hand: [] },
              { seat: 1, role: 'inspector', hand: [7, 8, 9] },
            ],
            deck,
          },
        }),
        legal: [],
      },
      {
        t: 'events',
        round: 1,
        replay: true,
        events: [
          { seq: 1, event: { t: 'game_started', killer: 0, inspector: 1 } },
          { seq: 2, event: { t: 'your_identity', card: 6 }, to: 0 },
          { seq: 3, event: { t: 'you_drew', cards: [7, 8, 9] }, to: 1 },
          { seq: 4, event: { t: 'turn_started', seat: 0, turn: 1 }, to: 0 },
        ],
      },
    )
    expect(screen.getByText('2 observers watching')).toBeInTheDocument()
    expect(screen.getByText('Ann', { selector: '.board__tag' })).toBeInTheDocument()

    const file = screen.getByRole('region', { name: 'The whole truth' })
    const seats = within(file).getAllByRole('listitem')
    expect(seats[0]).toHaveTextContent(`KillerAnnHiding as${name(6)}In handNo cards`)
    expect(seats[1]).toHaveTextContent(
      `InspectorBobHiding asNot chosen yetIn hand${[7, 8, 9].map(name).join(', ')}`,
    )
    expect(file).toHaveTextContent(
      `The deck, top card first${deck.slice(0, 8).map(name).join(', ')} … 2 cards left in the deck`,
    )
    const told = within(file).getByRole('list', { name: 'Told in private' })
    expect(
      within(told)
        .getAllByRole('listitem')
        .map((li) => li.textContent),
    ).toEqual([`To Bob You drew ${[7, 8, 9].map(name).join(', ')}.`, `To Ann You are ${name(6)}.`])
  })

  it('shows spies by agency, a team line by its agency, and nothing private yet as such', () => {
    stubFetch({ 'GET /api/modes': () => json(200, [shadowDuel]) })
    saveCredentials('BKTR', 'observer', { token: 'o', clientSeq: 0 })
    render(<ObserverScreen code="BKTR" />)
    const room = roomView({ mode: 'spy_games', status: 'in_game', round: 1, seats: [1, 2, 3, 4] })
    const ws = serve(
      observer,
      { t: 'room', room },
      {
        t: 'game',
        round: 1,
        mode: 'spy_games',
        view: spyView({
          sides: [
            { seats: [0, 2], trophies: [] },
            { seats: [1, 3], trophies: [] },
          ],
          teamPlay: true,
          order: [0, 1, 2, 3],
          xray: { identities: [4, 5, 6, 7], deck: [] },
        }),
        legal: [],
      },
    )
    const file = screen.getByRole('region', { name: 'The whole truth' })
    expect(within(file).getAllByText('Black Orchid')).toHaveLength(2)
    expect(file).toHaveTextContent('The deck is empty.')
    expect(file).toHaveTextContent('Nothing private yet.')

    push(ws, {
      t: 'events',
      round: 1,
      replay: false,
      events: [{ seq: 1, event: { t: 'partner_identity', seat: 2, card: 6 }, team: 0 }],
    })
    expect(within(file).getByRole('list', { name: 'Told in private' })).toHaveTextContent(
      `To Black Orchid`,
    )
  })

  it('shows the Hit List with its face-down names', () => {
    stubFetch({ 'GET /api/modes': () => json(200, [shadowDuel]) })
    saveCredentials('BKTR', 'observer', { token: 'o', clientSeq: 0 })
    render(<ObserverScreen code="BKTR" />)
    serve(
      observer,
      {
        t: 'room',
        room: roomView({ mode: 'hitman_sleuth', status: 'in_game', round: 1, seats: [1, 2] }),
      },
      {
        t: 'game',
        round: 1,
        mode: 'hitman_sleuth',
        view: hitView({
          xray: {
            seats: [
              { seat: 0, role: 'hitman', identity: 3, hand: [] },
              { seat: 1, role: 'sleuth', identity: 4, hand: [10, 11] },
            ],
            hitList: [20, 21],
            deck: [12],
          },
        }),
        legal: [],
      },
    )
    const file = screen.getByRole('region', { name: 'The whole truth' })
    expect(file).toHaveTextContent(`The list, face down${name(20)}, ${name(21)}`)
    expect(file).toHaveTextContent(`The deck, top card first${name(12)}`)
    expect(screen.getByText('Bob', { selector: '.board__tag' })).toBeInTheDocument()
  })

  it('leaves for good when the VIP sends observers away', () => {
    stubFetch({ 'GET /api/modes': () => json(200, [shadowDuel]) })
    saveCredentials('BKTR', 'observer', { token: 'o', clientSeq: 0 })
    render(<ObserverScreen code="BKTR" />)
    const ws = serve(observer, { t: 'room', room: roomView() })
    act(() => ws.drop(4006))
    expect(
      screen.getByRole('heading', { name: 'The VIP sent the observers of room BKTR away.' }),
    ).toBeInTheDocument()
    expect(loadCredentials('BKTR', 'observer')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Back to the start' }))
    expect(window.location.pathname).toBe('/')
  })
})
