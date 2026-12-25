import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { Marked } from './Marked'
import { seatMark } from './seatMark'
import { seatColor } from './seatColors'

const marks = (text: string) => {
  const { container } = render(
    <p>
      <Marked text={text} />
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
  it('runs each player’s colour over the names put in for players, and leaves the words as they are', () => {
    expect(
      marks(`${seatMark(2, 'Борис')} caught ${seatMark(0, 'Ann')}. ${seatMark(0, 'Ann')} left`),
    ).toEqual({
      text: 'Борис caught Ann. Ann left',
      marks: [
        ['Борис', seatColor(2)],
        ['Ann', seatColor(0)],
        ['Ann', seatColor(0)],
      ],
    })
  })

  it('never marks a word or a suspect who happens to share a player’s name', () => {
    // A player called Vera, and the suspect Vera: only the player's name, put in by the log, is marked.
    expect(marks(`To ${seatMark(1, 'Vera')}: you are Vera.`)).toEqual({
      text: 'To Vera: you are Vera.',
      marks: [['Vera', seatColor(1)]],
    })
  })

  it('leaves a line without players alone', () => {
    expect(marks('Nobody answered.')).toEqual({ text: 'Nobody answered.', marks: [] })
    expect(marks('')).toEqual({ text: '', marks: [] })
  })
})
