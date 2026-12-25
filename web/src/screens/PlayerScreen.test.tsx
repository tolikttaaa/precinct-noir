import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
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
  spyRing,
  spyView,
  hitList,
  hitView,
  catView,
  stubFetch,
} from '../test/fixtures'
import { PlayerScreen } from './PlayerScreen'

const me = { role: 'player', playerId: 1 } as const

describe('joining', () => {
  beforeEach(() => {
    vi.stubGlobal('WebSocket', FakeWebSocket)
  })

  it('looks the room up, takes a name and connects', async () => {
    stubFetch({
      'GET /api/rooms/BKTR': () =>
        json(200, {
          code: 'BKTR',
          status: 'lobby',
          players: 1,
          maxPlayers: 9,
          mode: 'killer_inspector',
        }),
      'POST /api/rooms/BKTR/players': () => json(201, { playerId: 2, playerToken: 'tok' }),
      'GET /api/modes': () => json(200, [shadowDuel]),
    })
    render(<PlayerScreen code="BKTR" />)
    expect(screen.getByRole('status')).toHaveTextContent('Looking up the room…')
    expect(await screen.findByText('1 player is waiting')).toBeInTheDocument()
    const join = screen.getByRole('button', { name: 'Join room' })
    expect(join).toBeDisabled()
    fireEvent.change(screen.getByRole('textbox', { name: 'Your name' }), {
      target: { value: '  Bob ' },
    })
    fireEvent.click(join)
    await waitFor(() => expect(FakeWebSocket.instances).toHaveLength(1))
    expect(loadCredentials('BKTR', 'player')).toEqual({ token: 'tok', playerId: 2, clientSeq: 0 })
    expect(screen.getByRole('status')).toHaveTextContent('Connecting…')
  })

  it.each([
    [{ status: 'lobby', players: 0 }, 'No one has joined yet'],
    [
      { status: 'in_game', players: 2 },
      'A game is running in this room. You can join when it ends.',
    ],
  ])('says what the room is doing: %o', async (room, text) => {
    stubFetch({
      'GET /api/rooms/BKTR': () => json(200, { code: 'BKTR', maxPlayers: 9, mode: 'x', ...room }),
    })
    render(<PlayerScreen code="BKTR" />)
    expect(await screen.findByText(text)).toBeInTheDocument()
  })

  it('explains a missing room and a refused join', async () => {
    stubFetch({
      'GET /api/rooms/BKTR': () => json(404, { error: 'room_not_found' }),
      'POST /api/rooms/BKTR/players': () => json(409, { error: 'name_taken' }),
    })
    const { unmount } = render(<PlayerScreen code="BKTR" />)
    expect(
      await screen.findByText('No room has the code BKTR. Check the code on the board.'),
    ).toBeInTheDocument()
    fireEvent.change(screen.getByRole('textbox', { name: 'Your name' }), {
      target: { value: 'Ann' },
    })
    fireEvent.submit(screen.getByRole('button', { name: 'Join room' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Someone in this room already uses that name.',
    )
    unmount()
  })
})

describe('in the room', () => {
  beforeEach(() => {
    vi.stubGlobal('WebSocket', FakeWebSocket)
    stubFetch({ 'GET /api/modes': () => json(200, [shadowDuel]) })
    saveCredentials('BKTR', 'player', { token: 'tok', playerId: 1, clientSeq: 0 })
  })

  async function enter(room = roomView(), you: { role: 'player'; playerId?: number } = me) {
    render(<PlayerScreen code="BKTR" />)
    expect(screen.getByRole('status')).toHaveTextContent('Connecting…')
    const ws = serve(you, { t: 'room', room })
    await screen.findAllByRole('switch') // the modes arrived
    return ws
  }

  it('lets the VIP run the lobby', async () => {
    const ws = await enter(
      roomView({
        members: [member(1, 'Ann'), member(2, 'Bob'), member(3, 'Cy')],
        hostConnected: false,
      }),
    )
    expect(
      screen.getByText("You're the VIP: you choose the game and start it."),
    ).toBeInTheDocument()
    expect(screen.getByText('The board screen is disconnected.')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Start game' }))
    fireEvent.click(screen.getAllByRole('button', { name: 'Remove' })[0])
    fireEvent.click(screen.getByRole('button', { name: 'Remove Bob?' }))
    expect(ws.commands()).toEqual([
      { t: 'start', clientSeq: 1 },
      { t: 'kick', clientSeq: 2, playerId: 2 },
    ])
    push(
      ws,
      { t: 'rejected', clientSeq: 2, reason: 'wrong_status' },
      { t: 'error', code: 'server_error' },
    )
    expect(screen.getByText('That can’t be done right now.')).toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent('Something went wrong. Try again.')
  })

  it('tells the VIP how many players are missing', async () => {
    await enter(roomView({ members: [member(1, 'Ann')] }))
    expect(screen.getByRole('button', { name: 'Needs 1 more player' })).toBeDisabled()
  })

  it('shows everyone else whom they are waiting for, and lets them leave', async () => {
    const ws = await enter(roomView({ vip: 2, members: [member(2, 'Bob'), member(1, 'Ann')] }))
    expect(screen.getByText('Waiting for Bob to start the game')).toBeInTheDocument()
    expect(screen.getByRole('switch', { name: 'Clues from the dead' })).toBeDisabled()
    expect(screen.getByRole('switch', { name: 'Let observers watch' })).toBeDisabled()
    fireEvent.click(screen.getByRole('button', { name: 'Leave room' }))
    fireEvent.click(screen.getByRole('button', { name: 'Tap again to leave' }))
    expect(ws.commands()).toEqual([{ t: 'leave', clientSeq: 1 }])
    act(() => ws.drop(1000))
    expect(screen.getByRole('heading', { name: 'You left room BKTR.' })).toBeInTheDocument()
    expect(loadCredentials('BKTR', 'player')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Back to the start' }))
    expect(window.location.pathname).toBe('/')
  })

  it('follows the game: playing or watching, the end-game button, nudges', async () => {
    const ws = await enter()
    push(ws, { t: 'room', room: roomView({ status: 'in_game', round: 1, seats: [1, 2] }) })
    expect(screen.getByRole('heading', { name: 'Shadow Duel is on' })).toBeInTheDocument()
    expect(screen.getByText('You play in this round.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Leave room' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'End game' }))
    fireEvent.click(screen.getByRole('button', { name: 'Tap again to end it for everyone' }))
    expect(ws.commands()).toEqual([{ t: 'end_game', clientSeq: 1 }])
    push(
      ws,
      { t: 'nudge', event: {} },
      { t: 'room', room: roomView({ status: 'in_game', round: 1, seats: [2, 3], vip: 2 }) },
    )
    expect(screen.getByText('Time’s up for this turn.')).toBeInTheDocument()
    expect(screen.getByText('You’re watching this round.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'End game' })).toBeNull()
  })

  it('shows everyone that observers are watching, and lets the VIP send them away mid-game', async () => {
    const ws = await enter()
    const room = roomView({ status: 'in_game', round: 1, seats: [1, 2] })
    push(ws, { t: 'room', room })
    expect(screen.queryByRole('button', { name: 'Send observers away' })).toBeNull()
    push(ws, { t: 'room', room: { ...room, observersAllowed: true, watching: 1 } })
    expect(screen.getByText('1 observer watching')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Send observers away' }))
    fireEvent.click(screen.getByRole('button', { name: 'Tap again to close their view' }))
    expect(ws.commands()).toEqual([{ t: 'set_observers', clientSeq: 1, allowed: false }])
  })

  it('shows how a game ended and lets the VIP play again', async () => {
    const ws = await enter()
    push(ws, {
      t: 'room',
      room: roomView({
        status: 'finished',
        round: 1,
        lastResult: { round: 1, kind: 'finished' },
      }),
    })
    expect(screen.getByText('Case closed')).toBeInTheDocument()
    expect(screen.getByText('The game is over.')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Play again' }))
    expect(ws.commands()).toEqual([{ t: 'play_again', clientSeq: 1 }])
    push(ws, { t: 'room', room: roomView({ status: 'finished', vip: 2 }) })
    expect(screen.getByText('Waiting for Bob to start the next round')).toBeInTheDocument()
  })

  it('says why everyone is back in the lobby when a game stopped early, but not after a normal finish', async () => {
    const ws = await enter()
    push(ws, {
      t: 'room',
      room: roomView({ round: 1, lastResult: { round: 1, kind: 'ended_by_host' } }),
    })
    expect(screen.getByText('The VIP ended the game.')).toBeInTheDocument()
    push(ws, {
      t: 'room',
      room: roomView({ round: 1, lastResult: { round: 1, kind: 'finished' } }),
    })
    expect(screen.queryByText('The game is over.')).toBeNull()
  })

  it('offers to join again after being removed', async () => {
    stubFetch({
      'GET /api/modes': () => json(200, [shadowDuel]),
      'GET /api/rooms/BKTR': () =>
        json(200, { code: 'BKTR', status: 'lobby', players: 1, maxPlayers: 9, mode: 'x' }),
    })
    const ws = await enter()
    act(() => ws.drop(4003))
    expect(
      screen.getByRole('heading', { name: 'You were removed from room BKTR.' }),
    ).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Join again' }))
    expect(await screen.findByRole('textbox', { name: 'Your name' })).toBeInTheDocument()
  })

  it('teaches the game in the lobby, and lets the VIP show it on the board', async () => {
    const ws = await enter()
    fireEvent.click(screen.getByRole('button', { name: 'How to play' }))
    expect(screen.getByRole('heading', { name: 'Two hunters in one crowd' })).toBeInTheDocument()
    // The rules bring their own bar of buttons; the lobby's steps aside until they're closed.
    expect(screen.queryByRole('button', { name: 'Start game' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Leave room' })).toBeNull()
    expect(document.querySelectorAll('.action-bar')).toHaveLength(1)
    fireEvent.click(screen.getByRole('button', { name: 'Show on the board' }))
    push(ws, { t: 'room', room: roomView({ guide: 0 }) })
    fireEvent.click(screen.getByRole('button', { name: 'Next' }))
    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    expect(ws.commands()).toEqual([
      { t: 'show_guide', clientSeq: 1, page: 0 },
      { t: 'show_guide', clientSeq: 2, page: 1 },
      { t: 'show_guide', clientSeq: 3 },
    ])
    expect(screen.getByRole('button', { name: 'Start game' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Leave room' })).toBeInTheDocument()
  })

  it('tells the others when the VIP is showing the walkthrough', async () => {
    await enter(roomView({ vip: 2, members: [member(2, 'Bob'), member(1, 'Ann')], guide: 2 }))
    expect(screen.getByText('Bob is showing how to play on the board.')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'How to play' }))
    expect(screen.queryByRole('button', { name: 'Show on the board' })).toBeNull()
  })

  it('plays the duel on the phone, with the end-game button below the board', async () => {
    const ws = await enter()
    push(
      ws,
      { t: 'room', room: roomView({ status: 'in_game', round: 1, seats: [1, 2] }) },
      {
        t: 'game',
        round: 1,
        mode: 'killer_inspector',
        seat: 0,
        view: duelView({ me: { seat: 0, role: 'killer', identity: 12, hand: [] } }),
        legal: [{ t: 'target', action: 'kill', targets: [6] }],
      },
    )
    expect(screen.getByRole('group', { name: 'The city' })).toBeInTheDocument()
    expect(screen.getByRole('main')).toContainElement(
      screen.getByRole('button', { name: 'End game' }),
    )
    fireEvent.click(screen.getByRole('button', { name: 'Dorothy' }))
    fireEvent.click(screen.getByRole('button', { name: 'Kill Dorothy' }))
    expect(ws.commands()).toEqual([
      {
        t: 'act',
        clientSeq: 1,
        decisionId: 7,
        choice: { t: 'target', action: 'kill', target: 6 },
      },
    ])
    push(ws, {
      t: 'room',
      room: roomView({
        status: 'finished',
        round: 1,
        seats: [1, 2],
        lastResult: { round: 1, kind: 'finished' },
      }),
    })
    push(ws, {
      t: 'game',
      round: 1,
      mode: 'killer_inspector',
      seat: 0,
      view: duelView({ pending: undefined, outcome: { winners: [0], reason: 'kill_quota' } }),
      legal: [],
    })
    expect(screen.getByText('Ann wins')).toBeInTheDocument()
    expect(screen.getByRole('contentinfo')).toContainElement(
      screen.getByRole('button', { name: 'Play again' }),
    )
  })

  it('plays Spy Ring on the phone', async () => {
    stubFetch({ 'GET /api/modes': () => json(200, [shadowDuel, spyRing]) })
    const members = [member(1, 'Ann'), member(2, 'Bob'), member(3, 'Cy')]
    const ws = await enter(roomView({ mode: 'spy_games', members }))
    push(
      ws,
      {
        t: 'room',
        room: roomView({
          mode: 'spy_games',
          members,
          status: 'in_game',
          round: 1,
          seats: [1, 2, 3],
        }),
      },
      {
        t: 'game',
        round: 1,
        mode: 'spy_games',
        seat: 0,
        view: spyView({ me: { seat: 0, side: 0, identity: 12, partners: [] } }),
        legal: [{ t: 'target', action: 'catch', targets: [6] }],
      },
    )
    expect(screen.getByText('You are a spy')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('tab', { name: 'Catch' }))
    fireEvent.click(screen.getByRole('button', { name: 'Dorothy' }))
    fireEvent.click(screen.getByRole('button', { name: 'Catch Dorothy' }))
    expect(ws.commands()).toEqual([
      {
        t: 'act',
        clientSeq: 1,
        decisionId: 7,
        choice: { t: 'target', action: 'catch', target: 6 },
      },
    ])
  })

  it('plays Cat Burglar on the phone', async () => {
    stubFetch({ 'GET /api/modes': () => json(200, [shadowDuel, spyRing, hitList]) })
    const members = [member(1, 'Ann'), member(2, 'Bob')]
    const ws = await enter(roomView({ mode: 'master_thief', members }))
    push(
      ws,
      {
        t: 'room',
        room: roomView({
          mode: 'master_thief',
          members,
          status: 'in_game',
          round: 1,
          seats: [1, 2],
        }),
      },
      {
        t: 'game',
        round: 1,
        mode: 'master_thief',
        seat: 0,
        view: catView({ me: { seat: 0, role: 'thief', identity: 12, hand: [6, 18] } }),
        legal: [{ t: 'target', action: 'steal', targets: [13] }],
      },
    )
    expect(screen.getByText('You’re the cat burglar')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('tab', { name: 'Steal' }))
    fireEvent.click(screen.getByRole('button', { name: /^Gus/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Rob Gus' }))
    expect(ws.commands()).toEqual([
      {
        t: 'act',
        clientSeq: 1,
        decisionId: 7,
        choice: { t: 'target', action: 'steal', target: 13 },
      },
    ])
  })

  it('plays The Hit List on the phone', async () => {
    stubFetch({ 'GET /api/modes': () => json(200, [shadowDuel, spyRing, hitList]) })
    const members = [member(1, 'Ann'), member(2, 'Bob')]
    const ws = await enter(roomView({ mode: 'hitman_sleuth', members }))
    push(
      ws,
      {
        t: 'room',
        room: roomView({
          mode: 'hitman_sleuth',
          members,
          status: 'in_game',
          round: 1,
          seats: [1, 2],
        }),
      },
      {
        t: 'game',
        round: 1,
        mode: 'hitman_sleuth',
        seat: 0,
        view: hitView({ me: { seat: 0, role: 'hitman', identity: 12, hand: [] } }),
        legal: [{ t: 'target', action: 'kill', targets: [13] }],
      },
    )
    expect(screen.getByText('You’re the hitman')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('tab', { name: 'Kill' }))
    fireEvent.click(screen.getByRole('button', { name: 'Gus' }))
    fireEvent.click(screen.getByRole('button', { name: 'Kill Gus' }))
    expect(ws.commands()).toEqual([
      {
        t: 'act',
        clientSeq: 1,
        decisionId: 7,
        choice: { t: 'target', action: 'kill', target: 13 },
      },
    ])
  })

  it('holds the start button for seven spies until the VIP turns on the rule', async () => {
    stubFetch({ 'GET /api/modes': () => json(200, [shadowDuel, spyRing]) })
    const members = ['Ann', 'Bob', 'Cy', 'Di', 'Ed', 'Flo', 'Gus'].map((name, i) =>
      member(i + 1, name),
    )
    const ws = await enter(roomView({ mode: 'spy_games', members, config: {} }))
    const held = await screen.findByRole('button', {
      name: 'Seven players need the “Seven players” rule',
    })
    expect(held).toBeDisabled()
    push(ws, {
      t: 'room',
      room: roomView({ mode: 'spy_games', members, config: { sevenPlayers: true } }),
    })
    expect(screen.getByRole('button', { name: 'Start game' })).toBeEnabled()
  })

  it('copes without its player number', async () => {
    await enter(roomView(), { role: 'player' })
    expect(screen.queryByText("You're the VIP: you choose the game and start it.")).toBeNull()
  })
})
