import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { PlayerFolder } from './PlayerFolder'

const folder = (reset?: number) => (
  <PlayerFolder
    reset={reset}
    turn={<p>Your move</p>}
    field={<p>The city</p>}
    game={<p>The log</p>}
    more={<p>How to play</p>}
  />
)

const sheet = (name: string) => screen.getByRole('tabpanel', { name })

describe('a player’s case folder', () => {
  it('keeps every sheet in the page, the shut ones marked for the laptop to hide', () => {
    render(folder())
    expect(screen.getByRole('tab', { name: 'Your turn', selected: true })).toBeInTheDocument()
    expect(sheet('Your turn')).not.toHaveAttribute('data-shut')
    expect(sheet('The case')).toHaveAttribute('data-shut')
    expect(sheet('More')).toHaveTextContent('How to play')
    expect(screen.getByText('The city')).toBeInTheDocument()
  })

  it('opens a sheet by its tab, and goes back to the turn when a new decision comes in', () => {
    const { rerender } = render(folder(1))
    fireEvent.click(screen.getByRole('tab', { name: 'The case' }))
    expect(sheet('The case')).not.toHaveAttribute('data-shut')
    expect(sheet('Your turn')).toHaveAttribute('data-shut')
    rerender(folder(1))
    expect(sheet('The case')).not.toHaveAttribute('data-shut')
    rerender(folder(2))
    expect(sheet('Your turn')).not.toHaveAttribute('data-shut')
    expect(sheet('The case')).toHaveAttribute('data-shut')
  })

  it('moves between the tabs with the arrow keys, Home and End', () => {
    render(folder())
    const tabs = screen.getByRole('tablist')
    const tab = (name: string) => screen.getByRole('tab', { name })
    // Only the open tab is in the page's tab order.
    expect(tab('Your turn')).toHaveAttribute('tabindex', '0')
    expect(tab('More')).toHaveAttribute('tabindex', '-1')
    fireEvent.keyDown(tabs, { key: 'ArrowLeft' })
    expect(tab('More')).toHaveAttribute('aria-selected', 'true')
    expect(tab('More')).toHaveFocus()
    fireEvent.keyDown(tabs, { key: 'ArrowRight' })
    expect(tab('Your turn')).toHaveAttribute('aria-selected', 'true')
    fireEvent.keyDown(tabs, { key: 'End' })
    expect(tab('More')).toHaveAttribute('aria-selected', 'true')
    fireEvent.keyDown(tabs, { key: 'Home' })
    expect(tab('Your turn')).toHaveAttribute('aria-selected', 'true')
    fireEvent.keyDown(tabs, { key: 'a' })
    expect(tab('Your turn')).toHaveAttribute('aria-selected', 'true')
  })

  it('takes the keyboard focus along to the turn tab when a new decision opens it', () => {
    const { rerender } = render(folder(1))
    const tab = (name: string) => screen.getByRole('tab', { name })
    fireEvent.keyDown(screen.getByRole('tablist'), { key: 'End' })
    expect(tab('More')).toHaveFocus()
    rerender(folder(2))
    expect(tab('Your turn')).toHaveFocus()
    // Focus elsewhere in the page stays where it is.
    tab('Your turn').blur()
    rerender(folder(3))
    expect(document.body).toHaveFocus()
  })
})
