import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { CatBurglarEvent, CatBurglarView, CatMeView, Opt } from '../../protocol/generated'
import { catView, member, roomView } from '../../test/fixtures'
import { CatPhone } from './CatPhone'

// Ann (seat 0) is the Thief as Gloria (12) with Dorothy (6) and Josephine (18) in hand; Bob (seat 1) is the
// Chief, whose plainclothes officer is Beatrice (2).
const thief: CatMeView = { seat: 0, role: 'thief', identity: 12, hand: [6, 18] }
const chief: CatMeView = { seat: 1, role: 'chief', identity: 2, hand: [] }
const room = roomView({
  status: 'in_game',
  mode: 'master_thief',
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
const steal: Opt = { t: 'target', action: 'steal', targets: [7, 13] }
const disguise: Opt = { t: 'pick', action: 'disguise', cards: [12, 6, 18], min: 1, max: 1 }
const accuse: Opt = { t: 'target', action: 'accuse', targets: [1, 2, 7] }
const swearIn: Opt = { t: 'simple', action: 'swear_in' }
const chiefTurn = (patch: Partial<CatBurglarView> = {}) =>
  catView({ me: chief, pending: { id: 7, actor: 1, kind: 'turn', prompt: 'turn' }, ...patch })

function phone(view: CatBurglarView, legal: Opt[] = [], events: CatBurglarEvent[] = []) {
  const send = vi.fn()
  const ui = (refusalId: number) => (
    <CatPhone
      room={{ ...room, status: view.outcome ? 'finished' : 'in_game' }}
      cat={{ view, legal, events }}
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

describe('the Thief’s phone on their turn', () => {
  it('opens on Shift, with the treasure and the uniforms on the city', () => {
    const { send } = phone(catView({ me: thief }), [shiftRow1, steal, disguise])
    expect(screen.getByText('Your turn. Take one action.')).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Shift', selected: true })).toBeInTheDocument()
    expect(lit()).toHaveLength(0)
    expect(document.querySelectorAll('.duel-phone__field .board__treasure')).toHaveLength(22)
    expect(document.querySelectorAll('.duel-phone__field [data-officer]')).toHaveLength(2)
    fireEvent.click(screen.getAllByRole('button', { name: 'Shift row 1 right' })[0])
    fireEvent.click(bar().getByRole('button', { name: 'Shift row 1 right' }))
    expect(send).toHaveBeenCalledWith(
      sent({ t: 'shift', action: 'shift', line: { axis: 'row', index: 0 }, by: 1 }),
    )
    expect(bar().getByText('Sent. Waiting for the board…')).toBeInTheDocument()
  })

  it('robs a lit suspect, and gets the controls back after a refusal', () => {
    const { send, refuse } = phone(catView({ me: thief }), [shiftRow1, steal, disguise])
    fireEvent.click(tab('Steal'))
    expect(panel().getByText(/^Take the treasure/)).toBeInTheDocument()
    expect(bar().getByText('Tap a lit suspect to rob.')).toBeInTheDocument()
    expect(lit()).toHaveLength(2)
    fireEvent.click(screen.getByRole('button', { name: 'Gus' }))
    fireEvent.click(bar().getByRole('button', { name: 'Rob Gus' }))
    expect(send).toHaveBeenCalledWith(sent({ t: 'target', action: 'steal', target: 13 }))
    refuse(1)
    expect(screen.getByRole('tab', { name: 'Shift', selected: true })).toBeInTheDocument()
  })

  it('changes disguise from the cards or in the city, and may stay the same', () => {
    const { send } = phone(catView({ me: thief }), [shiftRow1, steal, disguise])
    fireEvent.click(tab('Disguise'))
    expect(bar().getByText('Pick the card you’ll be.')).toBeInTheDocument()
    const cards = within(screen.getByRole('group', { name: 'Tap a card to choose it.' }))
    expect(cards.getAllByRole('button')).toHaveLength(3)
    fireEvent.click(cards.getByRole('button', { name: /^Gloria/ }))
    expect(bar().getByRole('button', { name: 'Stay Gloria' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('radio', { name: 'In the city' }))
    expect(lit()).toHaveLength(3)
    fireEvent.click(screen.getByRole('button', { name: /^Josephine/ }))
    fireEvent.click(bar().getByRole('button', { name: 'Become Josephine' }))
    expect(send).toHaveBeenCalledWith(sent({ t: 'pick', action: 'disguise', cards: [18] }))
  })

  it('says why Steal can’t be used', () => {
    phone(catView({ me: thief }), [shiftRow1, disguise])
    fireEvent.click(tab('Steal'))
    expect(panel().getByText(/^No treasure is left/)).toBeInTheDocument()
    expect(bar().getByText('Choose an action above.')).toBeInTheDocument()
  })

  it('grabs any treasure for free after a swearing-in, with no tabs', () => {
    const grab: Opt = { t: 'target', action: 'grab', targets: [1, 2, 24] }
    const { send } = phone(
      catView({ me: thief, pending: { id: 9, actor: 0, kind: 'forced', prompt: 'free_grab' } }),
      [grab],
    )
    expect(screen.getByText(/Grab any treasure in the city, for free/)).toBeInTheDocument()
    expect(screen.queryByRole('tab', { name: 'Steal' })).toBeNull()
    expect(screen.queryByRole('tab', { name: 'Grab' })).toBeNull()
    expect(lit()).toHaveLength(3)
    fireEvent.click(screen.getByRole('button', { name: /^Nora/ }))
    fireEvent.click(bar().getByRole('button', { name: 'Grab from Nora' }))
    expect(send).toHaveBeenCalledWith(sent({ t: 'target', action: 'grab', target: 24 }, 9))
  })

  it('chooses an identity at the start', () => {
    const choose: Opt = { t: 'pick', action: 'choose_identity', cards: [6, 12, 18], min: 1, max: 1 }
    const { send } = phone(
      catView({
        me: { ...thief, identity: undefined, hand: [6, 12, 18] },
        pending: { id: 3, actor: 0, kind: 'setup', prompt: 'choose_identity' },
      }),
      [choose],
    )
    expect(screen.getByText(/disguises for later/)).toBeInTheDocument()
    expect(bar().getByText('Tap a card to choose it.')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /^Dorothy/ }))
    fireEvent.click(bar().getByRole('button', { name: 'Be Dorothy' }))
    expect(send).toHaveBeenCalledWith(sent({ t: 'pick', action: 'choose_identity', cards: [6] }, 3))
  })

  it('keeps the identity and the spare disguises in the file', () => {
    phone(catView({ me: thief }))
    expect(screen.getByText('You’re the cat burglar')).toBeInTheDocument()
    hold()
    expect(screen.getByText('Your other disguises')).toBeInTheDocument()
  })
})

describe('the Chief’s phone', () => {
  it('accuses a lit suspect', () => {
    const { send } = phone(chiefTurn(), [shiftRow1, accuse, swearIn])
    fireEvent.click(tab('Accuse'))
    expect(lit()).toHaveLength(3)
    fireEvent.click(screen.getByRole('button', { name: /^Duke/ }))
    fireEvent.click(bar().getByRole('button', { name: 'Accuse Duke' }))
    expect(send).toHaveBeenCalledWith(sent({ t: 'target', action: 'accuse', target: 7 }))
  })

  it('swears in an officer in one tap, then sends one home', () => {
    const { send } = phone(chiefTurn(), [shiftRow1, accuse, swearIn])
    fireEvent.click(tab('Swear in'))
    expect(panel().getByText(/^The top card of the deck/)).toBeInTheDocument()
    fireEvent.click(bar().getByRole('button', { name: 'Swear in' }))
    expect(send).toHaveBeenCalledWith(sent({ t: 'simple', action: 'swear_in' }))
  })

  it('picks the officer who goes home', () => {
    const dismiss: Opt = { t: 'pick', action: 'dismiss', cards: [0, 20, 24], min: 1, max: 1 }
    const { send } = phone(
      chiefTurn({ pending: { id: 8, actor: 1, kind: 'substep', prompt: 'dismiss' } }),
      [dismiss],
    )
    expect(screen.getByText('Three officers are in uniform now. Pick the one who goes home.'))
    fireEvent.click(screen.getByRole('button', { name: /^Lillian/ }))
    fireEvent.click(bar().getByRole('button', { name: 'Send Lillian home' }))
    expect(send).toHaveBeenCalledWith(sent({ t: 'pick', action: 'dismiss', cards: [20] }, 8))
  })

  it('picks the plainclothes officer with the switch on', () => {
    const choose: Opt = { t: 'pick', action: 'choose_officer', cards: [2, 9, 16], min: 1, max: 1 }
    const { send } = phone(
      chiefTurn({
        me: { ...chief, identity: undefined, hand: [2, 9, 16] },
        pending: { id: 2, actor: 1, kind: 'setup', prompt: 'choose_officer' },
      }),
      [choose],
    )
    fireEvent.click(screen.getByRole('button', { name: /^Elmer/ }))
    fireEvent.click(bar().getByRole('button', { name: 'Make Elmer my officer' }))
    expect(send).toHaveBeenCalledWith(sent({ t: 'pick', action: 'choose_officer', cards: [9] }, 2))
    hold()
    expect(screen.getByText('The cards you drew')).toBeInTheDocument()
  })

  it('says why Swear in can’t be used, and keeps the plainclothes officer in the file', () => {
    phone(chiefTurn({ deckCount: 0 }), [shiftRow1, accuse])
    fireEvent.click(tab('Swear in'))
    expect(
      panel().getByText('The deck is empty, so no one is left to swear in.'),
    ).toBeInTheDocument()
    hold()
    expect(screen.getByText('Your plainclothes officer')).toBeInTheDocument()
  })
})

describe('around the game', () => {
  it('lets someone without a seat watch the haul', () => {
    phone(catView())
    expect(screen.getByText('Ann to move.')).toBeInTheDocument()
    expect(screen.getByText('You’re watching this round.')).toBeInTheDocument()
    expect(document.querySelector('.cat-haul__count')).toHaveTextContent('3 of 25')
  })

  it('ends with the verdict at the top and the room’s buttons in the bar', () => {
    phone(
      catView({
        me: thief,
        pending: undefined,
        outcome: { winners: [1], reason: 'thief_caught' },
        reveal: {
          seats: [
            { seat: 0, role: 'thief', identity: 12, hand: [6, 18] },
            { seat: 1, role: 'chief', identity: 2, hand: [] },
          ],
        },
      }),
    )
    expect(screen.getByText('The police chief caught the cat burglar.')).toBeInTheDocument()
    expect(screen.getByText('Spare disguises: Dorothy, Josephine')).toBeInTheDocument()
    expect(bar().getByRole('button', { name: 'End game' })).toBeInTheDocument()
  })

  it('explains every action, and opens the rules and comes back', () => {
    phone(catView({ me: chief }))
    fireEvent.click(screen.getByText('What can I do now?'))
    expect(
      screen.getByText(/^Arrest a suspect next to your plainclothes officer/),
    ).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'How to play' }))
    expect(screen.getByRole('heading', { name: 'A city full of treasure' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Back to the game' }))
    expect(screen.getByRole('button', { name: 'How to play' })).toBeInTheDocument()
  })
})
