/**
 * Whether the board's cards lean at an angle on this device (the TV or the watch page). On by default,
 * remembered per device, like the sound levels. Off lays every card straight.
 */
const KEY = 'precinctnoir.cardTilt'

let on: boolean | undefined
const listeners = new Set<() => void>()

export function cardTiltOn(): boolean {
  if (on === undefined) {
    try {
      on = localStorage.getItem(KEY) !== 'off'
    } catch {
      on = true // Blocked storage: the default.
    }
  }
  return on
}

export function setCardTilt(value: boolean): void {
  on = value
  try {
    localStorage.setItem(KEY, value ? 'on' : 'off')
  } catch {
    // The choice lasts for this page only.
  }
  listeners.forEach((listener) => listener())
}

export function subscribeCardTilt(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** Forgets the setting read so far, so each test starts from storage. */
export function resetCardTiltForTests(): void {
  on = undefined
}
