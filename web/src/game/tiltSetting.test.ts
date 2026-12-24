import { afterEach, describe, expect, it, vi } from 'vitest'
import { cardTiltOn, resetCardTiltForTests, setCardTilt, subscribeCardTilt } from './tiltSetting'

afterEach(() => {
  vi.restoreAllMocks()
})

describe('the card tilt setting', () => {
  it('is on until turned off, and is remembered on this device', () => {
    expect(cardTiltOn()).toBe(true)
    const heard = vi.fn()
    const stop = subscribeCardTilt(heard)
    setCardTilt(false)
    expect(heard).toHaveBeenCalledOnce()
    expect(cardTiltOn()).toBe(false)
    resetCardTiltForTests()
    expect(cardTiltOn()).toBe(false)
    stop()
    setCardTilt(true)
    expect(heard).toHaveBeenCalledOnce()
    resetCardTiltForTests()
    expect(cardTiltOn()).toBe(true)
  })

  it('falls back to on, for this page only, when storage is blocked', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    expect(cardTiltOn()).toBe(true)
    setCardTilt(false)
    expect(cardTiltOn()).toBe(false)
  })
})
