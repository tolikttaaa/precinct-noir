import { act, fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { loadCredentials, saveCredentials } from '../net/credentials'
import { FakeWebSocket } from '../test/fakeWebSocket'
import {
  duelView,
  json,
  member,
  push,
  roomView,
  serve,
  shadowDuel,
  spyView,
  hitView,
  catView,
  stubFetch,
} from '../test/fixtures'
import { TvScreen } from './TvScreen'
import { logLine } from '../test/queries'

const host = { role: 'host' } as const

describe('TvScreen', () => {
  beforeEach(() => {
    vi.stubGlobal('WebSocket', FakeWebSocket)
    stubFetch({
      'GET /api/modes': () => json(200, [shadowDuel]),
      'GET /api/config': () => json(200, { version: '0.1.0', commit: '1e96502aaaa' }),
    })
  })

  it('sends a screen that did not open the room to the join page', () => {
    render(<TvScreen code="BKTR" />)
    expect(
      screen.getByRole('heading', { name: 'This screen isn’t the board for room BKTR.' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Join as a player' })).toHaveAttribute('href', '/BKTR')
  })

  it('claims no free or full seats while it doesn’t know the game’s size', async () => {
    stubFetch({
      'GET /api/modes': () => json(500, {}),
      'GET /api/config': () => json(200, { version: '0.1.0', commit: '1e96502aaaa' }),
    })
    saveCredentials('BKTR', 'host', { token: 'h', clientSeq: 0 })
    render(<TvScreen code="BKTR" />)
    serve(host, { t: 'room', room: roomView({ members: [member(1, 'Ann')] }) })
    expect(await screen.findByText('Waiting for Ann to start the game')).toBeInTheDocument()
    expect(screen.queryByText(/Every seat is taken/)).toBeNull()
    expect(screen.queryByText(/more seat/)).toBeNull()
  })

  it('shows the code, how to join and the line-up while people arrive', async () => {
    saveCredentials('BKTR', 'host', { token: 'h', clientSeq: 0 })
    render(<TvScreen code="BKTR" />)
    expect(screen.getByRole('status')).toHaveTextContent('Connecting…')
    const ws = serve(host, { t: 'room', room: roomView({ vip: undefined, members: [] }) })
    expect(ws.sent[0]).toEqual({ t: 'hello', room: 'BKTR', token: 'h' })
    expect(screen.getByText('BKTR', { selector: '.code-stamp__code' })).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Or point a phone camera here' })).toBeInTheDocument()
    expect(document.querySelector('.room-spread__address')).toHaveTextContent(
      `Join at ${window.location.host}/BKTR`,
    )
    expect(screen.getByRole('img', { name: 'Room code: B K T R' })).toBeInTheDocument()
    expect(screen.getByText('Waiting for players to join')).toBeInTheDocument()

    // One seat still free: a dashed empty note says so.
    push(ws, { t: 'room', room: roomView({ members: [member(1, 'Ann')] }) })
    expect(await screen.findByText('+ 1 more seat')).toBeInTheDocument()
    expect(screen.getByText('Waiting for Ann to start the game')).toBeInTheDocument()

    push(ws, { t: 'room', room: roomView() })
    expect(
      await screen.findByText('Every seat is taken. Waiting for Ann to start the game'),
    ).toBeInTheDocument()
    expect(screen.queryByText('+ 1 more seat')).toBeNull()
    expect(screen.getByRole('heading', { name: 'Shadow Duel' })).toBeInTheDocument()
    expect(screen.getByText('Version 0.1.0 · 1e96502')).toBeInTheDocument()

    push(ws, { t: 'room', room: roomView({ status: 'in_game', round: 1, seats: [2, 1] }) })
    expect(screen.getByRole('heading', { name: 'Shadow Duel is on' })).toBeInTheDocument()
    expect(screen.queryByText('BKTR', { selector: '.code-stamp__code' })).toBeNull()

    push(ws, {
      t: 'room',
      room: roomView({ status: 'finished', round: 1, lastResult: { round: 1, kind: 'finished' } }),
    })
    expect(screen.getByText('The game is over.')).toBeInTheDocument()
    expect(screen.getByText('Waiting for Ann to start the next round')).toBeInTheDocument()

    push(ws, {
      t: 'room',
      room: roomView({ round: 2, lastResult: { round: 2, kind: 'idle_timeout' } }),
    })
    expect(screen.getByText('The game ended after two hours without a move.')).toBeInTheDocument()
  })

  it('shows the walkthrough page the VIP chose, then the duel and its verdict', () => {
    saveCredentials('BKTR', 'host', { token: 'h', clientSeq: 0 })
    render(<TvScreen code="BKTR" />)
    const ws = serve(host, { t: 'room', room: roomView({ guide: 3 }) })
    expect(screen.getByRole('heading', { name: 'Next to you' })).toBeInTheDocument()
    expect(screen.getByText('Room BKTR')).toBeInTheDocument()
    expect(screen.queryByText('BKTR', { selector: '.code-stamp__code' })).toBeNull()

    push(
      ws,
      { t: 'room', room: roomView({ status: 'in_game', round: 1, seats: [1, 2] }) },
      { t: 'game', round: 1, mode: 'killer_inspector', view: duelView(), legal: [] },
      {
        t: 'events',
        replay: false,
        round: 1,
        events: [{ seq: 1, event: { t: 'game_started', killer: 0, inspector: 1 } }],
      },
    )
    expect(screen.getByRole('group', { name: 'The city' })).toBeInTheDocument()
    expect(
      screen.getByText(logLine('Ann is the killer. Bob is the inspector.')),
    ).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('Ann to move.')

    push(
      ws,
      { t: 'room', room: roomView({ status: 'finished', round: 1, seats: [1, 2] }) },
      {
        t: 'game',
        round: 1,
        mode: 'killer_inspector',
        view: duelView({ pending: undefined, outcome: { winners: [1], reason: 'killer_caught' } }),
        legal: [],
      },
    )
    expect(screen.getByText('Bob wins')).toBeInTheDocument()
    expect(screen.getByText('Waiting for Ann to start the next round')).toBeInTheDocument()
    push(ws, {
      t: 'room',
      room: roomView({ status: 'finished', round: 1, seats: [1, 2], vip: undefined, members: [] }),
    })
    expect(screen.queryByText('Waiting for Ann to start the next round')).toBeNull()
  })

  it('shows a Spy Ring game on the board, and its verdict with what happens next', () => {
    saveCredentials('BKTR', 'host', { token: 'h', clientSeq: 0 })
    render(<TvScreen code="BKTR" />)
    const members = [member(1, 'Ann'), member(2, 'Bob'), member(3, 'Cy')]
    const ws = serve(host, {
      t: 'room',
      room: roomView({ mode: 'spy_games', members, status: 'in_game', round: 1, seats: [1, 2, 3] }),
    })
    push(ws, { t: 'game', round: 1, mode: 'spy_games', view: spyView(), legal: [] })
    expect(screen.getByRole('group', { name: 'The city' })).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('Ann to move.')
    push(
      ws,
      {
        t: 'room',
        room: roomView({
          mode: 'spy_games',
          members,
          status: 'finished',
          round: 1,
          seats: [1, 2, 3],
        }),
      },
      {
        t: 'game',
        round: 1,
        mode: 'spy_games',
        view: spyView({ pending: undefined, outcome: { winners: [2], reason: 'trophies' } }),
        legal: [],
      },
    )
    expect(screen.getByText('Cy wins')).toBeInTheDocument()
    expect(screen.getByText('Waiting for Ann to start the next round')).toBeInTheDocument()
  })

  it('shows a Hit List game on the board, with the target stamped', () => {
    saveCredentials('BKTR', 'host', { token: 'h', clientSeq: 0 })
    render(<TvScreen code="BKTR" />)
    const members = [member(1, 'Ann'), member(2, 'Bob')]
    const ws = serve(host, {
      t: 'room',
      room: roomView({
        mode: 'hitman_sleuth',
        members,
        status: 'in_game',
        round: 1,
        seats: [1, 2],
      }),
    })
    push(ws, { t: 'game', round: 1, mode: 'hitman_sleuth', view: hitView(), legal: [] })
    expect(screen.getByRole('group', { name: 'The city' })).toBeInTheDocument()
    expect(screen.getByText('The hit list')).toBeInTheDocument()
    expect(document.querySelectorAll('[data-target]')).toHaveLength(1)
  })

  it('shows a Cat Burglar game on the board, with its treasure and haul', () => {
    saveCredentials('BKTR', 'host', { token: 'h', clientSeq: 0 })
    render(<TvScreen code="BKTR" />)
    const members = [member(1, 'Ann'), member(2, 'Bob')]
    const ws = serve(host, {
      t: 'room',
      room: roomView({ mode: 'master_thief', members, status: 'in_game', round: 1, seats: [1, 2] }),
    })
    push(ws, { t: 'game', round: 1, mode: 'master_thief', view: catView(), legal: [] })
    expect(screen.getByRole('group', { name: 'The city' })).toBeInTheDocument()
    expect(screen.getByText('Stolen')).toBeInTheDocument()
    expect(document.querySelectorAll('.board__treasure')).toHaveLength(22)
  })

  it('offers a new room when this one closes', () => {
    saveCredentials('BKTR', 'host', { token: 'h', clientSeq: 0 })
    render(<TvScreen code="BKTR" />)
    act(() => FakeWebSocket.latest().drop(4004))
    expect(screen.getByRole('heading', { name: 'Room BKTR has closed.' })).toBeInTheDocument()
    expect(loadCredentials('BKTR', 'host')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Open a new room' }))
    expect(window.location.pathname).toBe('/')
  })
})
