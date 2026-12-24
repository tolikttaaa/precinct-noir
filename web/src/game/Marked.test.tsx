import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { member, roomView } from '../test/fixtures'
import { Marked } from './Marked'
import { seatColor } from './seatColors'

const room = roomView({
  status: 'in_game',
  members: [member(1, 'Ann'), member(2, 'Anna'), member(3, 'Борис'), member(4, 'Ann')],
  seats: [1, 2, 3, 4, 9],
})

const marks = (text: string, r = room) => {
  const { container } = render(
    <p>
      <Marked room={r} text={text} />
    </p>,
  )
  return {
    text: container.textContent,
    marks: [...container.querySelectorAll('mark')].map((m) => [
      m.textContent,
      (m as HTMLElement).style.getPropertyValue('--seat'),
    ]),
  }
}

describe('a case-log line with the players highlighted', () => {
  it('runs each player’s colour over their name, and leaves the words as they are', () => {
    expect(marks('Борис caught Ann; Anna watched. Ann again.')).toEqual({
      text: 'Борис caught Ann; Anna watched. Ann again.',
      marks: [
        ['Борис', seatColor(2)],
        ['Ann', seatColor(0)],
        ['Anna', seatColor(1)],
        ['Ann', seatColor(0)],
      ],
    })
  })

  it('marks only whole words, and no one without a name', () => {
    expect(marks('Annex and Борисов, ?').marks).toEqual([])
    expect(marks('Борис: end').marks).toEqual([['Борис', seatColor(2)]])
  })

  it('is the plain line when nobody plays yet', () => {
    expect(marks('Every spy for themselves.', roomView())).toEqual({
      text: 'Every spy for themselves.',
      marks: [],
    })
  })
})
