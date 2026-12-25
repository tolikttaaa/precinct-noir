import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { HitListEvent, HitListView, HitMeView, Opt } from '../../protocol/generated'
import { hitView, member, roomView, tile } from '../../test/fixtures'
import { HitPhone } from './HitPhone'
import { logLine } from '../../test/queries'

// Ann (seat 0) is the Hitman, hiding as Gloria (12, the middle); Bob (seat 1) is the Sleuth as Dorothy (6).
const hitman: HitMeView = { seat: 0, role: 'hitman', identity: 12, hand: [] }
const sleuth: HitMeView = { seat: 1, role: 'sleuth', identity: 6, hand: [1, 2] }
const room = roomView({
  status: 'in_game',
  mode: 'hitman_sleuth',
  round: 1,
  members: [member(1, 'Ann'), member(2, 'Bob')],
  seats: [1, 2],
})
const shiftRow1: Opt = {
  t: 'shift',
  action: 'shift',
  moves: [
    { line: { axis: 'row', index: 0 }, by: 1 },
    { line: { axis: 'row', index: 0 }, by: -1 },
  ],
}
const kill: Opt = { t: 'target', action: 'kill', targets: [7, 13] }
const escape: Opt = { t: 'simple', action: 'escape' }
const expose: Opt = { t: 'target', action: 'expose', targets: [0, 1, 6, 7, 12] }
const exonerate: Opt = { t: 'simple', action: 'exonerate' }
const sleuthTurn = (patch: Partial<HitListView> = {}) =>
  hitView({ me: sleuth, pending: { id: 7, actor: 1, kind: 'turn', prompt: 'turn' }, ...patch })

function phone(view: HitListView, legal: Opt[] = [], events: HitListEvent[] = []) {
  const send = vi.fn()
  const ui = (refusalId: number) => (
    <HitPhone
      room={{ ...room, status: view.outcome ? 'finished' : 'in_game' }}
      hit={{ view, legal, events }}
      send={send}
      refusalId={refusalId}
      footer={<button type="button">End game</button>}
    />
  )
  const { rerender } = render(ui(0))
  return { send, refuse: (id: number) => rerender(ui(id)) }
}

const bar = () => within(screen.getByRole('contentinfo'))
const sent = (choice: object, decisionId = 7) => ({ t: 'act', decisionId, choice })
const tab = (name: string) => screen.getByRole('tab', { name })
const panel = () => within(document.getElementById('action-panel') as HTMLElement)
const lit = () => document.querySelectorAll('.duel-phone__field [data-lit]')
const hold = () =>
  fireEvent.pointerDown(screen.getByRole('button', { name: 'Your file: Hold to look' }))

describe('the Hitman’s phone on their turn', () => {
  it('opens on Shift, with the target stamped on the city', () => {
    const { send } = phone(hitView({ me: hitman }), [shiftRow1, kill, escape])
    expect(screen.getByText('Your turn. Take one action.')).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Shift', selected: true })).toBeInTheDocument()
    expect(lit()).toHaveLength(0)
    expect(document.querySelectorAll('.duel-phone__field [data-target]')).toHaveLength(1)
    fireEvent.click(screen.getAllByRole('button', { name: 'Shift row 1 right' })[0])
    fireEvent.click(bar().getByRole('button', { name: 'Shift row 1 right' }))
    expect(send).toHaveBeenCalledWith(
      sent({ t: 'shift', action: 'shift', line: { axis: 'row', index: 0 }, by: 1 }),
    )
    expect(bar().getByText('Sent. Waiting for the board…')).toBeInTheDocument()
  })

  it('kills a lit neighbour, and gets the controls back after a refusal', () => {
    const { send, refuse } = phone(hitView({ me: hitman }), [shiftRow1, kill, escape])
    fireEvent.click(tab('Kill'))
    expect(panel().getByText(/^Kill a living suspect/)).toBeInTheDocument()
    expect(bar().getByText('Tap a lit suspect to kill.')).toBeInTheDocument()
    expect(lit()).toHaveLength(2)
    fireEvent.click(screen.getByRole('button', { name: 'Gus' }))
    fireEvent.click(bar().getByRole('button', { name: 'Kill Gus' }))
    expect(send).toHaveBeenCalledWith(sent({ t: 'target', action: 'kill', target: 13 }))
    refuse(1)
    expect(screen.getByRole('tab', { name: 'Shift', selected: true })).toBeInTheDocument()
  })

  it('escapes in one tap', () => {
    const { send } = phone(hitView({ me: hitman }), [shiftRow1, kill, escape])
    fireEvent.click(tab('Escape'))
    fireEvent.click(bar().getByRole('button', { name: 'Escape' }))
    expect(send).toHaveBeenCalledWith(sent({ t: 'simple', action: 'escape' }))
  })

  it('says why an action can’t be taken', () => {
    phone(hitView({ me: hitman }), [])
    for (const [name, why] of [
      ['Kill', /^No one alive is next to you/],
      ['Escape', /^Escaping needs two cards/],
      ['Shift', /^No row or column can move/],
      ['Collapse', /^The city closes up only when/],
    ] as const) {
      fireEvent.click(tab(name))
      expect(tab(name)).toHaveAttribute('data-off')
      expect(panel().getByText(why)).toBeInTheDocument()
      expect(bar().getByText('Choose an action above.')).toBeInTheDocument()
    }
  })

  it('collapses one way or the other, picking a body in each line', () => {
    const collapse: Opt = {
      t: 'collapse',
      action: 'collapse',
      options: [
        { direction: 'columns', lines: [[0], [1, 6]] },
        { direction: 'rows', lines: [[0, 1], [6]] },
      ],
    }
    const { send } = phone(hitView({ me: hitman }), [shiftRow1, collapse])
    fireEvent.click(tab('Collapse'))
    expect(bar().getByText('Choose which way the city closes up.')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Take a body from each column' }))
    expect(bar().getByRole('button', { name: 'Collapse' })).toBeDisabled()
    fireEvent.click(screen.getByRole('button', { name: 'Dorothy' }))
    fireEvent.click(bar().getByRole('button', { name: 'Collapse' }))
    expect(send).toHaveBeenCalledWith(
      sent({ t: 'collapse', action: 'collapse', direction: 'columns', picks: [0, 6] }),
    )
  })

  it('may collapse again, or stop, with no tabs', () => {
    const again: Opt[] = [
      { t: 'collapse', action: 'collapse', options: [{ direction: 'rows', lines: [[0], [6]] }] },
      { t: 'simple', action: 'stop_collapsing' },
    ]
    const view = hitView({
      me: hitman,
      pending: { id: 7, actor: 0, kind: 'substep', prompt: 'collapse_more' },
    })
    const { send } = phone(view, again)
    expect(screen.queryByRole('tablist', { name: 'Actions' })).toBeNull()
    expect(bar().getByRole('button', { name: 'Collapse again' })).toBeEnabled()
    fireEvent.click(bar().getByRole('button', { name: 'Stop' }))
    expect(send).toHaveBeenCalledWith(sent({ t: 'simple', action: 'stop_collapsing' }))
  })

  it('can ask for a way first and still stop', () => {
    const again: Opt[] = [
      {
        t: 'collapse',
        action: 'collapse',
        options: [
          { direction: 'rows', lines: [[0], [6]] },
          { direction: 'columns', lines: [[0], [6]] },
        ],
      },
      { t: 'simple', action: 'stop_collapsing' },
    ]
    phone(
      hitView({
        me: hitman,
        pending: { id: 7, actor: 0, kind: 'substep', prompt: 'collapse_more' },
      }),
      again,
    )
    expect(bar().getByText('Choose which way the city closes up.')).toBeInTheDocument()
    expect(bar().getByRole('button', { name: 'Stop' })).toBeInTheDocument()
  })

  it('picks which face-down name leaves the list, when the Hitman may see it', () => {
    const view = hitView({
      me: hitman,
      hitList: [23, 22],
      hitListVisibleToHitman: true,
      pending: { id: 7, actor: 0, kind: 'reaction', prompt: 'return_card' },
    })
    const { send } = phone(view, [
      { t: 'pick', action: 'return_card', cards: [23, 22], min: 1, max: 1 },
    ])
    expect(
      screen.getByText('The sleuth guessed wrong. Pick the face-down name that leaves your list.'),
    ).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Milo' }))
    fireEvent.click(bar().getByRole('button', { name: 'Send Milo back' }))
    expect(send).toHaveBeenCalledWith(sent({ t: 'pick', action: 'return_card', cards: [23] }))
  })
})

describe('the Sleuth’s phone', () => {
  it('exposes a lit suspect', () => {
    const { send } = phone(sleuthTurn(), [shiftRow1, expose, exonerate])
    fireEvent.click(tab('Expose'))
    expect(bar().getByText('Tap a lit suspect to expose.')).toBeInTheDocument()
    expect(lit()).toHaveLength(5)
    fireEvent.click(screen.getByRole('button', { name: 'Gloria' }))
    fireEvent.click(bar().getByRole('button', { name: 'Expose Gloria' }))
    expect(send).toHaveBeenCalledWith(sent({ t: 'target', action: 'expose', target: 12 }))
  })

  it('clears a suspect: one tap to draw, then a card to put face up', () => {
    const { send } = phone(sleuthTurn(), [shiftRow1, expose, exonerate])
    fireEvent.click(tab('Clear a suspect'))
    fireEvent.click(bar().getByRole('button', { name: 'Clear a suspect' }))
    expect(send).toHaveBeenCalledWith(sent({ t: 'simple', action: 'exonerate' }))
  })

  it('says why Expose and Clear can’t be used', () => {
    phone(sleuthTurn(), [])
    fireEvent.click(tab('Expose'))
    expect(panel().getByText('No one can be exposed right now.')).toBeInTheDocument()
    fireEvent.click(tab('Clear a suspect'))
    expect(panel().getByText(/^You have no card to clear/)).toBeInTheDocument()
  })

  it('places a card from the hand, chosen from the cards or in the city', () => {
    const view = sleuthTurn({
      me: { ...sleuth, hand: [1, 2, 20] },
      board: {
        rows: 5,
        cols: 5,
        tiles: Array.from({ length: 25 }, (_, id) => tile(id, { alive: id !== 20 })),
        removed: [],
      },
      pending: { id: 7, actor: 1, kind: 'substep', prompt: 'exonerate_place' },
    })
    const { send } = phone(view, [
      { t: 'pick', action: 'exonerate_place', cards: [1, 2, 20], min: 1, max: 1 },
    ])
    expect(bar().getByText('Tap a card to choose it.')).toBeInTheDocument()
    expect(document.querySelectorAll('.pick [data-dead]')).toHaveLength(1)
    fireEvent.click(screen.getByLabelText('In the city'))
    expect(lit()).toHaveLength(3)
    fireEvent.click(screen.getByLabelText('Cards'))
    fireEvent.click(screen.getByRole('button', { name: 'Abe' }))
    fireEvent.click(bar().getByRole('button', { name: 'Clear Abe' }))
    expect(send).toHaveBeenCalledWith(sent({ t: 'pick', action: 'exonerate_place', cards: [1] }))
  })

  it('chooses an identity at the start, or a new one after a hit', () => {
    const { send } = phone(
      hitView({
        me: { seat: 1, role: 'sleuth', hand: [1, 2, 3] },
        pending: { id: 7, actor: 1, kind: 'setup', prompt: 'choose_identity' },
      }),
      [{ t: 'pick', action: 'choose_identity', cards: [1, 2, 3], min: 1, max: 1 }],
    )
    expect(screen.getByText(/^You drew three suspects/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Bruno' }))
    fireEvent.click(bar().getByRole('button', { name: 'Be Bruno' }))
    expect(send).toHaveBeenCalledWith(sent({ t: 'pick', action: 'choose_identity', cards: [3] }))
  })
})

describe('the file and the rest of the screen', () => {
  it('keeps the Sleuth’s identity and hand in the file', () => {
    phone(sleuthTurn({ pending: { id: 7, actor: 0, kind: 'turn', prompt: 'turn' } }))
    expect(screen.getByText('You’re the sleuth')).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('Ann to move.')
    hold()
    expect(screen.getByText('Evidence in your hand')).toBeInTheDocument()
    expect(
      screen.getByText(/^You are Dorothy\. Evidence in your hand: Abe, Beatrice\.$/),
    ).toBeInTheDocument()
  })

  it('shows the Hitman the face-down list in the file, only with the switch', () => {
    phone(
      hitView({ me: hitman, hitList: [23, 22], hitListVisibleToHitman: true, pending: undefined }),
    )
    expect(screen.getByText('You’re the hitman')).toBeInTheDocument()
    hold()
    expect(screen.getByText('Your list, face down')).toBeInTheDocument()
    expect(screen.getByText(/Your list, face down: Milo, Mabel\./)).toBeInTheDocument()
  })

  it('lets someone without a seat watch', () => {
    phone(hitView(), [], [{ t: 'exposed', seat: 1, target: 7, correct: false }])
    expect(screen.getByText('You’re watching this round.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Your file: Hold to look' })).toBeNull()
    expect(screen.getByText(logLine('Bob pointed at Duke: not the hitman.'))).toBeInTheDocument()
  })

  it('ends with the verdict at the top and the room’s buttons in the bar', () => {
    phone(
      hitView({
        me: hitman,
        pending: undefined,
        outcome: { winners: [0], reason: 'list_complete' },
        reveal: { seats: [{ seat: 0, role: 'hitman', identity: 12, hand: [] }], hitList: [] },
      }),
    )
    expect(screen.getByText('Ann wins')).toBeInTheDocument()
    expect(bar().getByRole('button', { name: 'End game' })).toBeInTheDocument()
    expect(Element.prototype.scrollIntoView).toHaveBeenCalled()
  })

  it('explains every action, and opens the rules and comes back', () => {
    phone(sleuthTurn({ pending: { id: 7, actor: 0, kind: 'turn', prompt: 'turn' } }))
    fireEvent.click(screen.getByText('What can I do now?'))
    expect(screen.getByText('Expose')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'How to play' }))
    expect(screen.getByRole('heading', { name: 'A contract in the crowd' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Back to the game' }))
    expect(screen.getByRole('button', { name: 'How to play' })).toBeInTheDocument()
  })

  it('puts the players’ notes on the case sheet, the key to the colours in the log', () => {
    phone(hitView({ me: hitman, pending: undefined }))
    const notes = screen
      .getByRole('tabpanel', { name: 'The case' })
      .querySelectorAll<HTMLElement>('.duel-seats__seat')
    expect(notes).toHaveLength(2)
    expect(notes[0]).toHaveTextContent('Hitman')
  })
})
