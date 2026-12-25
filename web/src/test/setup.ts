import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import i18next from 'i18next'
import { afterEach, beforeEach, vi } from 'vitest'
import { resetConfigForTests } from '../hooks/useConfig'
import { resetModesForTests } from '../hooks/useModes'
import { initI18n } from '../i18n'
import { resetCardTiltForTests } from '../game/tiltSetting'
import { resetTurnstileForTests } from '../net/turnstile'
import { resetLevelsForTests } from '../sound/levels'
import { resetMusicForTests } from '../sound/music'
import { FakeWebSocket } from './fakeWebSocket'

initI18n('en')

// jsdom doesn't scroll; tests check that the app asked to.
window.scrollTo = vi.fn() as typeof window.scrollTo
Element.prototype.scrollIntoView = vi.fn()

// jsdom 31.3 answers media queries, saying motion is allowed, which turns on every animation. Tests that care
// about motion stub `matchMedia` themselves; everything else gets a screen that matches no query.
window.matchMedia = ((query: string) => ({
  matches: false,
  media: query,
  onchange: null,
  addListener: () => {},
  removeListener: () => {},
  addEventListener: () => {},
  removeEventListener: () => {},
  dispatchEvent: () => false,
})) as typeof window.matchMedia

beforeEach(() => {
  vi.mocked(window.scrollTo).mockClear()
  vi.mocked(Element.prototype.scrollIntoView).mockClear()
  FakeWebSocket.reset()
  window.history.replaceState(null, '', '/')
})

// Testing Library only auto-cleans when Vitest globals are enabled; unmount explicitly after each test.
afterEach(async () => {
  cleanup()
  localStorage.clear()
  resetModesForTests()
  resetConfigForTests()
  resetTurnstileForTests()
  resetMusicForTests()
  resetLevelsForTests()
  resetCardTiltForTests()
  delete window.turnstile
  await i18next.changeLanguage('en')
})
