import { act } from '@testing-library/react'
import { vi } from 'vitest'
import type {
  MemberView,
  ModeInfo,
  RoomView,
  ServerMessage,
  ShadowDuelView,
  SpyRingView,
  HitListView,
  CatBurglarView,
  TileView,
  You,
} from '../protocol/generated'
import { FakeWebSocket } from './fakeWebSocket'

export const member = (id: number, name: string, connected = true): MemberView => ({
  id,
  name,
  connected,
})

export function roomView(patch: Partial<RoomView> = {}): RoomView {
  return {
    code: 'BKTR',
    status: 'lobby',
    version: 1,
    round: 0,
    vip: 1,
    members: [member(1, 'Ann'), member(2, 'Bob')],
    hostConnected: true,
    mode: 'killer_inspector',
    config: { interrogateDeadOnBoard: true },
    seats: [],
    observersAllowed: false,
    watching: 0,
    ...patch,
  }
}

export const shadowDuel: ModeInfo = {
  id: 'killer_inspector',
  minPlayers: 2,
  maxPlayers: 2,
  config: { options: [{ t: 'toggle', key: 'interrogateDeadOnBoard', default: true }] },
}

export function json(
  status: number,
  body: unknown,
  headers: Record<string, string> = {},
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...headers },
  })
}

type Route = (init?: RequestInit) => Response | Promise<Response>

/** Stubs `fetch` with routes like `'GET /api/modes'`. Anything else fails like a network error. */
export function stubFetch(routes: Record<string, Route>) {
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const route = routes[`${init?.method ?? 'GET'} ${String(input)}`]
    if (!route) throw new TypeError(`no route for ${init?.method ?? 'GET'} ${String(input)}`)
    return route(init)
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

/** Opens the latest socket and walks it through the hello: welcome, then [messages] (inside `act`). */
export function serve(you: You, ...messages: ServerMessage[]): FakeWebSocket {
  const socket = FakeWebSocket.latest()
  act(() => {
    socket.open()
    socket.receive({ t: 'welcome', you, protocol: 1 })
    messages.forEach((m) => socket.receive(m))
  })
  return socket
}

/** Pushes server messages to [socket] inside `act`. */
export function push(socket: FakeWebSocket, ...messages: ServerMessage[]): void {
  act(() => messages.forEach((m) => socket.receive(m)))
}

/** A 5×5 Shadow Duel view over suspects 0–24 (Ada, Abe, Beatrice… row by row), killer in seat 0. */
export function duelView(patch: Partial<ShadowDuelView> = {}): ShadowDuelView {
  return {
    board: {
      rows: 5,
      cols: 5,
      tiles: Array.from({ length: 25 }, (_, id) => tile(id)),
      removed: [],
    },
    deckCount: 20,
    discard: [],
    outOfPlay: [],
    seats: [
      { seat: 0, role: 'killer', handCount: 0 },
      { seat: 1, role: 'inspector', handCount: 3 },
    ],
    kills: 0,
    killsToWin: 14,
    turn: 3,
    interrogateDeadOnBoard: true,
    pending: { id: 7, actor: 0, kind: 'turn', prompt: 'turn' },
    ...patch,
  }
}

export function tile(id: number, patch: Partial<TileView> = {}): TileView {
  return { id, alive: true, exonerated: false, arrested: false, tokens: [], ...patch }
}

/** [view] with the tiles for [ids] changed by [patch]. */
export function withTiles(
  view: ShadowDuelView,
  ids: readonly number[],
  patch: Partial<TileView>,
): ShadowDuelView {
  return {
    ...view,
    board: {
      ...view.board,
      tiles: view.board.tiles.map((t) => (ids.includes(t.id) ? { ...t, ...patch } : t)),
    },
  }
}

export const spyRing: ModeInfo = {
  id: 'spy_games',
  minPlayers: 3,
  maxPlayers: 9,
  config: {
    options: [
      { t: 'toggle', key: 'teamsShareIdentities', default: false },
      { t: 'toggle', key: 'sevenPlayers', default: false },
      { t: 'toggle', key: 'forceFreeForAll', default: false },
    ],
  },
}

/** A 5×5 Spy Ring view over suspects 0–24, three spies alone (seats 0–2), seat 0 to move. */
export function spyView(patch: Partial<SpyRingView> = {}): SpyRingView {
  return {
    board: {
      rows: 5,
      cols: 5,
      tiles: Array.from({ length: 25 }, (_, id) => tile(id)),
      removed: [],
    },
    deckCount: 22,
    discard: [],
    sides: [
      { seats: [0], trophies: [] },
      { seats: [1], trophies: [] },
      { seats: [2], trophies: [] },
    ],
    teamPlay: false,
    order: [0, 1, 2],
    trophiesToWin: 4,
    turn: 3,
    teamsShareIdentities: false,
    pending: { id: 7, actor: 0, kind: 'turn', prompt: 'turn' },
    ...patch,
  }
}

export const hitList: ModeInfo = {
  id: 'hitman_sleuth',
  minPlayers: 2,
  maxPlayers: 2,
  config: {
    options: [
      { t: 'toggle', key: 'interrogateDeadOnBoard', default: true },
      { t: 'toggle', key: 'hitListVisibleToHitman', default: false },
    ],
  },
}

/**
 * A 5×5 Hit List view over suspects 0–24: seat 0 is the Hitman, seat 1 the Sleuth (with two cards in hand),
 * the target is Nora (24) with two names face down, and seat 0 is to move.
 */
export function hitView(patch: Partial<HitListView> = {}): HitListView {
  return {
    board: {
      rows: 5,
      cols: 5,
      tiles: Array.from({ length: 25 }, (_, id) => tile(id)),
      removed: [],
    },
    deckCount: 14,
    discard: [],
    outOfPlay: [],
    seats: [
      { seat: 0, role: 'hitman', handCount: 0 },
      { seat: 1, role: 'sleuth', handCount: 2 },
    ],
    target: 24,
    listCount: 2,
    struck: [],
    turn: 3,
    interrogateDeadOnBoard: true,
    hitListVisibleToHitman: false,
    pending: { id: 7, actor: 0, kind: 'turn', prompt: 'turn' },
    ...patch,
  }
}

export const catBurglar: ModeInfo = {
  id: 'master_thief',
  minPlayers: 2,
  maxPlayers: 2,
  config: {
    options: [
      { t: 'toggle', key: 'chiefChoosesOfficers', default: false },
      { t: 'toggle', key: 'matchPlay', default: false },
    ],
  },
}

/**
 * A 5×5 Cat Burglar view over suspects 0–24, treasure on all but [stolen] (by default 3, 4 and 5), uniformed
 * officers on 0 and 24: seat 0 is the Thief (two disguises in hand), seat 1 the Chief, and seat 0 is to move.
 */
export function catView(
  patch: Partial<CatBurglarView> = {},
  stolen: readonly number[] = [3, 4, 5],
): CatBurglarView {
  return {
    board: {
      rows: 5,
      cols: 5,
      tiles: Array.from({ length: 25 }, (_, id) =>
        tile(id, {
          tokens: stolen.includes(id) ? [] : ['treasure'],
          officer: id === 0 || id === 24 ? { stunned: false } : undefined,
        }),
      ),
      removed: [],
    },
    deckCount: 17,
    discard: [],
    seats: [
      { seat: 0, role: 'thief', handCount: 2 },
      { seat: 1, role: 'chief', handCount: 0 },
    ],
    stolen: stolen.length,
    treasureTotal: 25,
    turn: 3,
    chiefChoosesOfficers: false,
    matchPlay: false,
    pending: { id: 7, actor: 0, kind: 'turn', prompt: 'turn' },
    ...patch,
  }
}
