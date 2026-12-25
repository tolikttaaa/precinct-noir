import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { Opt, SpyMeView, SpyRingEvent, SpyRingView } from '../../protocol/generated'
import { member, roomView, spyView } from '../../test/fixtures'
import { SpyPhone } from './SpyPhone'
import { logLine } from '../../test/queries'

// Ann (seat 0) hides as Gloria (12, the middle of the board); Bob is seat 1, Cy seat 2, Di seat 3.
const ann: SpyMeView = { seat: 0, side: 0, identity: 12, partners: [] }
const room = roomView({
  status: 'in_game',
  mode: 'spy_games',
  round: 1,
  members: [member(1, 'Ann'), member(2, 'Bob'), member(3, 'Cy'), member(4, 'Di')],
  seats: [1, 2, 3, 4],
})
const shiftRow1: Opt = {
  t: 'shift',
  action: 'shift',
  moves: [
    { line: { axis: 'row', index: 0 }, by: 1 },
    { line: { axis: 'row', index: 0 }, by: -1 },
  ],
}
const catchOpt: Opt = { t: 'target', action: 'catch', targets: [6, 7] }
const interrogateOpt: Opt = { t: 'target', action: 'interrogate', targets: [6, 7, 12] }
const turn = [shiftRow1, catchOpt, interrogateOpt]

function phone(view: SpyRingView, legal: Opt[] = [], events: SpyRingEvent[] = []) {
  const send = vi.fn()
  const ui = (refusalId: number) => (
    <SpyPhone
      room={{ ...room, status: view.outcome ? 'finished' : 'in_game' }}
      spy={{ view, legal, events }}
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

describe('a spy’s phone on their turn', () => {
  it('opens on Shift, so nothing lights up around the player until they choose to', () => {
    const { send } = phone(spyView({ me: ann }), turn)
    expect(screen.getByText('Your turn. Take one action.')).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Shift', selected: true })).toBeInTheDocument()
    expect(lit()).toHaveLength(0)
    expect(
      bar().getByText('Tap an arrow on the edge to slide a row or column.'),
    ).toBeInTheDocument()
    fireEvent.click(screen.getAllByRole('button', { name: 'Shift row 1 right' })[0])
    fireEvent.click(bar().getByRole('button', { name: 'Shift row 1 right' }))
    expect(send).toHaveBeenCalledWith(
      sent({ t: 'shift', action: 'shift', line: { axis: 'row', index: 0 }, by: 1 }),
    )
    expect(bar().getByText('Sent. Waiting for the board…')).toBeInTheDocument()
  })

  it('catches a lit neighbour, and gets the controls back after a refusal', () => {
    const { send, refuse } = phone(spyView({ me: ann }), turn)
    fireEvent.click(tab('Catch'))
    expect(
      panel().getByText(/^Name a living suspect in one of the eight tiles/),
    ).toBeInTheDocument()
    expect(bar().getByText('Tap a lit suspect to catch.')).toBeInTheDocument()
    expect(lit()).toHaveLength(2)
    fireEvent.click(screen.getByRole('button', { name: 'Dorothy' }))
    fireEvent.click(bar().getByRole('button', { name: 'Catch Dorothy' }))
    expect(send).toHaveBeenCalledWith(sent({ t: 'target', action: 'catch', target: 6 }))
    refuse(1)
    expect(screen.getByRole('tab', { name: 'Shift', selected: true })).toBeInTheDocument()
  })

  it('interrogates, yourself included', () => {
    const { send } = phone(spyView({ me: ann }), turn)
    fireEvent.click(tab('Interrogate'))
    expect(bar().getByText('Tap a lit suspect to interrogate.')).toBeInTheDocument()
    expect(lit()).toHaveLength(3)
    fireEvent.click(screen.getByRole('button', { name: 'Gloria' }))
    fireEvent.click(bar().getByRole('button', { name: 'Interrogate Gloria' }))
    expect(send).toHaveBeenCalledWith(sent({ t: 'target', action: 'interrogate', target: 12 }))
  })

  it('says why an action can’t be taken', () => {
    phone(spyView({ me: ann }), [interrogateOpt])
    for (const [name, why] of [
      ['Catch', /^No one alive is next to you/],
      ['Shift', /^No row or column can move/],
      ['Collapse', /^The city closes up only when/],
    ] as const) {
      fireEvent.click(tab(name))
      expect(tab(name)).toHaveAttribute('data-off')
      expect(panel().getByText(why)).toBeInTheDocument()
      expect(bar().getByText('Choose an action above.')).toBeInTheDocument()
    }
    phone(spyView({ me: ann }), [shiftRow1])
    fireEvent.click(screen.getAllByRole('tab', { name: 'Interrogate' })[1])
    expect(screen.getByText('No one can be interrogated right now.')).toBeInTheDocument()
  })

  it('collapses the city one way or the other, picking a body in each line', () => {
    const collapse: Opt = {
      t: 'collapse',
      action: 'collapse',
      options: [
        { direction: 'columns', lines: [[0], [1, 6]] },
        { direction: 'rows', lines: [[0, 1], [6]] },
      ],
    }
    const { send } = phone(spyView({ me: ann }), [shiftRow1, collapse])
    fireEvent.click(tab('Collapse'))
    expect(bar().getByText('Choose which way the city closes up.')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Take a body from each column' }))
    expect(bar().getByText('Tap a lit body. 1 line still needs one.')).toBeInTheDocument()
    expect(bar().getByRole('button', { name: 'Collapse' })).toBeDisabled()
    fireEvent.click(screen.getByRole('button', { name: 'Dorothy' }))
    expect(bar().getByText('Ready: one body from each line.')).toBeInTheDocument()
    fireEvent.click(bar().getByRole('button', { name: 'Collapse' }))
    expect(send).toHaveBeenCalledWith(
      sent({ t: 'collapse', action: 'collapse', direction: 'columns', picks: [0, 6] }),
    )
  })

  it('may collapse again, or stop, with no other tabs', () => {
    const again: Opt[] = [
      { t: 'collapse', action: 'collapse', options: [{ direction: 'rows', lines: [[0], [6]] }] },
      { t: 'simple', action: 'stop_collapsing' },
    ]
    const view = spyView({
      me: ann,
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
      spyView({ me: ann, pending: { id: 7, actor: 0, kind: 'substep', prompt: 'collapse_more' } }),
      again,
    )
    expect(bar().getByText('Choose which way the city closes up.')).toBeInTheDocument()
    expect(bar().getByRole('button', { name: 'Stop' })).toBeInTheDocument()
  })
})

describe('a spy’s phone the rest of the time', () => {
  const hold = () =>
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Your file: Hold to look' }))

  it('keeps the identity in the file; partners show there, hidden unless the agency shares', () => {
    const view = spyView({
      me: { seat: 0, side: 1, identity: 12, partners: [{ seat: 2 }] },
      teamPlay: true,
      sides: [
        { seats: [1, 3], trophies: [] },
        { seats: [0, 2], trophies: [] },
      ],
      pending: { id: 7, actor: 1, kind: 'turn', prompt: 'turn' },
    })
    phone(view)
    expect(screen.getByText('Agent of Grey Fedora')).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('Bob to move.')
    expect(screen.queryByRole('contentinfo')?.textContent).toBe('')
    hold()
    expect(screen.getByText('Your partners')).toBeInTheDocument()
    expect(screen.getByText('Hidden, even from you')).toBeInTheDocument()
    expect(screen.getByText(/^You are Gloria\. Cy is your partner\.$/)).toBeInTheDocument()
    expect(screen.getByText('Ann').closest('li')).toHaveTextContent('you')
  })

  it('shows a partner’s identity when the agency shares identities', () => {
    phone(
      spyView({
        me: { seat: 0, side: 0, identity: 12, partners: [{ seat: 2, identity: 6 }] },
        teamPlay: true,
        sides: [
          { seats: [0, 2], trophies: [] },
          { seats: [1, 3], trophies: [] },
        ],
        teamsShareIdentities: true,
      }),
    )
    hold()
    expect(screen.getByText(/Cy, your partner, is Dorothy\./)).toBeInTheDocument()
  })

  it('calls a lone spy a spy', () => {
    phone(spyView({ me: ann, pending: { id: 7, actor: 1, kind: 'turn', prompt: 'turn' } }))
    expect(screen.getByText('You are a spy')).toBeInTheDocument()
  })

  it('lets someone without a seat watch', () => {
    phone(spyView(), [], [{ t: 'nobody', seat: 1, target: 7 }])
    expect(screen.getByText('You’re watching this round.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Your file: Hold to look' })).toBeNull()
    expect(screen.queryByText('What can I do now?')).toBeNull()
    expect(
      screen.getByText(logLine('Bob tried to catch Duke. Nobody answered.')),
    ).toBeInTheDocument()
  })

  it('ends with the verdict at the top and the room’s buttons in the bar', () => {
    phone(
      spyView({
        me: ann,
        pending: undefined,
        outcome: { winners: [0], reason: 'trophies' },
        reveal: { identities: [12, 0, 24] },
      }),
    )
    expect(screen.getByText('Ann wins')).toBeInTheDocument()
    expect(bar().getByRole('button', { name: 'End game' })).toBeInTheDocument()
    expect(Element.prototype.scrollIntoView).toHaveBeenCalled()
  })

  it('explains every action, and opens the rules and comes back', () => {
    phone(spyView({ me: ann, pending: { id: 7, actor: 1, kind: 'turn', prompt: 'turn' } }))
    expect(screen.getByText('What can I do now?')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'How to play' }))
    expect(screen.getByRole('heading', { name: 'A city full of spies' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Back to the game' }))
    expect(screen.getByRole('button', { name: 'How to play' })).toBeInTheDocument()
  })
})
