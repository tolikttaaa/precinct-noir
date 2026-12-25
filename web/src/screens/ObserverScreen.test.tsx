import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { suspectName } from '../game/suspects'
import { loadCredentials, saveCredentials } from '../net/credentials'
import { FakeWebSocket } from '../test/fakeWebSocket'
import {
  duelView,
  hitView,
  catView,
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
/** Opens one of the folder's tabs beside the city: Game, View or File. */
const folder = (tab: string | RegExp) => fireEvent.click(screen.getByRole('tab', { name: tab }))
/** The hints' sticker for one player, or undefined when they have none. */
const sticker = (name: string) =>
  within(screen.getByRole('list', { name: 'Players to look for' }))
    .queryAllByRole('listitem')
    .find((li) => li.querySelector('strong')?.textContent === name)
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
            hunches: [],
          },
        }),
        legal: [],
        perspectives: [],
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
    // The folder opens on the game: the TV's side panel.
    expect(screen.getByRole('tab', { name: 'Game' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('tabpanel')).toHaveTextContent('Turn 3')
    // The players are notes on the folder's edge, in their colours, under every tab.
    const notes = () => [...document.querySelectorAll('.case-folder__stickers .duel-seats__seat')]
    // Each note says who the player hides as and what they hold.
    expect(notes().map((note) => note.textContent)).toEqual([
      `KillerAnnHiding as${name(6)}In handNo cards`,
      `InspectorBobHiding asNot chosen yetIn hand${[7, 8, 9].map(name).join(', ')}`,
    ])
    expect(screen.getByRole('tabpanel').querySelector('.duel-seats')).toBeNull()
    // With nothing learned yet, the switch says there's nobody to look for, on the View sheet.
    folder('View')
    expect(notes()).toHaveLength(2)
    fireEvent.click(screen.getByRole('switch', { name: 'Where could they be' }))
    expect(screen.getByText('Nobody to look for yet.')).toBeInTheDocument()
    folder('Game')
    expect(screen.queryByText('Nobody to look for yet.')).toBeNull()
    expect(screen.getByText('Ann', { selector: '.board__tag' })).toBeInTheDocument()

    folder('File')
    const file = screen.getByRole('region', { name: 'The whole truth' })
    // The file keeps the rest: the next draws, then a count.
    expect(file).toHaveTextContent(
      `The deck, top card first${deck.slice(0, 3).map(name).join(', ')} … ${deck.length - 3} cards left in the deck`,
    )
    expect(file).not.toHaveTextContent('Hiding as')
    const told = within(file).getByRole('list', { name: 'Told in private' })
    expect(
      within(told)
        .getAllByRole('listitem')
        .map((li) => li.textContent),
    ).toEqual([`To Bob You drew ${[7, 8, 9].map(name).join(', ')}.`, `To Ann You are ${name(6)}.`])
  })

  it('sees the board through each player’s eyes, and where each one could be, as dots', () => {
    stubFetch({ 'GET /api/modes': () => json(200, [shadowDuel]) })
    saveCredentials('BKTR', 'observer', { token: 'o', clientSeq: 0 })
    const { container } = render(<ObserverScreen code="BKTR" />)
    const xray = {
      seats: [
        { seat: 0, role: 'killer' as const, identity: 6, hand: [] },
        { seat: 1, role: 'inspector' as const, identity: 12, hand: [7, 8, 9] },
      ],
      deck: [20, 21],
      hunches: [
        { knower: 1, target: 0, suspects: [5, 6, 10] },
        { knower: 0, target: 1, suspects: [12, 13] },
      ],
    }
    serve(
      observer,
      { t: 'room', room: roomView({ status: 'in_game', round: 1, seats: [1, 2] }) },
      {
        t: 'game',
        round: 1,
        mode: 'killer_inspector',
        view: duelView({ xray }),
        legal: [],
        perspectives: [
          { seat: 0, view: duelView({ me: { seat: 0, role: 'killer', identity: 6, hand: [] } }) },
          {
            seat: 1,
            view: duelView({ me: { seat: 1, role: 'inspector', identity: 12, hand: [7, 8, 9] } }),
          },
        ],
      },
      {
        t: 'events',
        round: 1,
        replay: true,
        events: [
          { seq: 2, event: { t: 'your_identity', card: 6 }, to: 0 },
          { seq: 3, event: { t: 'you_drew', cards: [7, 8, 9] }, to: 1 },
        ],
      },
    )
    const cell = (id: number) =>
      [...container.querySelectorAll<HTMLElement>('.board__cell')].find((c) =>
        c.textContent?.includes(name(id)),
      )!

    // The whole truth: both tags, no overlay until it's switched on.
    folder('View')
    expect(screen.getByRole('button', { name: 'The whole truth' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(container.querySelectorAll('.board__tag')).toHaveLength(2)
    expect(container.querySelectorAll('.board__dots')).toHaveLength(0)
    fireEvent.click(screen.getByRole('switch', { name: 'Where could they be' }))
    expect(screen.getByText(/rivals haven’t ruled out/)).toBeInTheDocument()
    // Dots show everyone at once, each in their own colour; the chips are the key.
    expect(container.querySelectorAll('.board__dots')).toHaveLength(5)
    expect(within(cell(6)).getByLabelText('Ann')).toBeInTheDocument()
    expect(within(cell(13)).getByLabelText('Bob')).toBeInTheDocument()
    expect(within(cell(7)).queryByLabelText(/Ann|Bob/)).toBeNull()
    // The key, on the View sheet: a sticker per player, with the number of places they could be.
    expect(sticker('Ann')).toHaveTextContent('Ann3 places')
    expect(sticker('Bob')).toHaveTextContent('Bob2 places')

    // Through Bob's eyes: only his tag, his own card and hand marked, his hunch, and only what he was told.
    fireEvent.click(screen.getByRole('button', { name: 'Through Bob’s eyes' }))
    expect(screen.getByText(/Where Bob can’t yet rule out/)).toBeInTheDocument()
    // The View tab says whose eyes are on.
    expect(screen.getByRole('tab', { name: 'View: Bob' })).toBeInTheDocument()
    expect([...container.querySelectorAll('.board__tag')].map((tag) => tag.textContent)).toEqual([
      'Bob',
    ])
    expect(sticker('Ann')).toHaveTextContent('Ann3 places')
    expect(sticker('Bob')).toBeUndefined()
    folder('File')
    const file = screen.getByRole('region', { name: 'What Bob knows' })
    // Only Bob's note shows his secrets.
    const notes = [...container.querySelectorAll('.case-folder__stickers .duel-seats__seat')]
    expect(notes.map((note) => note.textContent)).toEqual([
      'KillerAnn',
      `InspectorBobHiding as${name(12)}In hand${[7, 8, 9].map(name).join(', ')}`,
    ])
    expect(file).not.toHaveTextContent('The deck')
    expect(
      within(within(file).getByRole('list', { name: 'Told in private' }))
        .getAllByRole('listitem')
        .map((li) => li.textContent),
    ).toEqual([`To Bob You drew ${[7, 8, 9].map(name).join(', ')}.`])

    // Switched off, the board is plain again.
    folder('View: Bob')
    fireEvent.click(screen.getByRole('switch', { name: 'Where could they be' }))
    expect(container.querySelectorAll('.board__dots')).toHaveLength(0)
    expect(screen.queryByRole('list', { name: 'Players to look for' })).not.toBeInTheDocument()

    // Back to the whole truth: every tag again.
    fireEvent.click(screen.getByRole('button', { name: 'The whole truth' }))
    expect(container.querySelectorAll('.board__tag')).toHaveLength(2)
    folder('File')
    expect(screen.getByRole('region', { name: 'The whole truth' })).toBeInTheDocument()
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
          xray: { identities: [4, 5, 6, 7], deck: [], hunches: [] },
        }),
        legal: [],
        perspectives: [],
      },
    )
    folder('File')
    const file = screen.getByRole('region', { name: 'The whole truth' })
    // Every spy's note says whom they hide as, agency by agency (seats 0 and 2, then 1 and 3).
    const spies = [...document.querySelectorAll('.case-folder__stickers .spy-notes__spy')]
    expect(spies.map((spy) => spy.querySelector('dd')?.textContent)).toEqual([4, 6, 5, 7].map(name))
    // Each tag on the board wears the colour of its spy's note: Bob, first of the cool agency, blue.
    const tag = [...document.querySelectorAll<HTMLElement>('.board__tag')].find(
      (t) => t.textContent === 'Bob',
    )!
    expect(tag.style.getPropertyValue('--tag')).toBe('#3e9bff')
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
            hunches: [],
          },
        }),
        legal: [],
        perspectives: [],
      },
    )
    folder('File')
    const file = screen.getByRole('region', { name: 'The whole truth' })
    expect(file).toHaveTextContent(`The list, face down${name(20)}, ${name(21)}`)
    expect(file).toHaveTextContent(`The deck, top card first${name(12)}`)
    expect(screen.getByText('Bob', { selector: '.board__tag' })).toBeInTheDocument()
  })

  it('shows Cat Burglar with every secret and the private lines', () => {
    stubFetch({ 'GET /api/modes': () => json(200, [shadowDuel]) })
    saveCredentials('BKTR', 'observer', { token: 'o', clientSeq: 0 })
    render(<ObserverScreen code="BKTR" />)
    serve(
      observer,
      {
        t: 'room',
        room: roomView({ mode: 'master_thief', status: 'in_game', round: 1, seats: [1, 2] }),
      },
      {
        t: 'game',
        round: 1,
        mode: 'master_thief',
        view: catView({
          xray: {
            seats: [
              { seat: 0, role: 'thief', identity: 3, hand: [10, 11] },
              { seat: 1, role: 'chief', identity: 4, hand: [] },
            ],
            deck: [12],
            hunches: [],
          },
        }),
        legal: [],
        perspectives: [],
      },
      {
        t: 'events',
        round: 1,
        replay: true,
        events: [{ seq: 1, event: { t: 'your_officer', card: 4 }, to: 1 }],
      },
    )
    folder('File')
    const file = screen.getByRole('region', { name: 'The whole truth' })
    expect(file).toHaveTextContent(`The deck, top card first${name(12)}`)
    expect(file).toHaveTextContent(`Your plainclothes officer is ${name(4)}.`)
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
