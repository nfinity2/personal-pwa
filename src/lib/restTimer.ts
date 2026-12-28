import { get, writable } from 'svelte/store'

const KEY = 'paevik:rest-end'
/** A timer that ended longer ago than this is no longer worth showing. */
const STALE_MS = 10 * 60_000

export const isStale = (end: number, now = Date.now()): boolean => now - end > STALE_MS

function read(): number | null {
  try {
    const end = Number(localStorage.getItem(KEY))
    return end > 0 && !isStale(end) ? end : null
  } catch {
    return null
  }
}

/** End time in epoch milliseconds, or null when no timer is shown. */
export const restEnd = writable<number | null>(read())

function set(end: number | null): void {
  restEnd.set(end)
  try {
    if (end === null) localStorage.removeItem(KEY)
    else localStorage.setItem(KEY, String(end))
  } catch {
    // Without storage the timer still works until the page is closed.
  }
}

export function startRest(seconds: number, now = Date.now()): void {
  if (seconds > 0) set(now + seconds * 1000)
}

export function addRest(seconds: number, now = Date.now()): void {
  set(Math.max(get(restEnd) ?? now, now) + seconds * 1000)
}

export const stopRest = (): void => set(null)

export const secondsLeft = (end: number, now: number): number => Math.max(0, Math.ceil((end - now) / 1000))

export const formatClock = (seconds: number): string =>
  `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`

let audio: AudioContext | undefined

/** iOS only allows sound from a context that was started during a tap. */
export function unlockAudio(): void {
  try {
    audio ??= new AudioContext()
    if (audio.state !== 'running') audio.resume().catch(() => {})
  } catch {
    // No sound available.
  }
}

export function beep(): void {
  try {
    // Without an earlier tap there is no context, and a new one could not play.
    if (!audio) return
    unlockAudio()
    for (const delay of [0, 0.25, 0.5]) {
      const at = audio.currentTime + delay
      const tone = audio.createOscillator()
      const gain = audio.createGain()
      tone.frequency.value = 880
      gain.gain.setValueAtTime(0.3, at)
      gain.gain.exponentialRampToValueAtTime(0.001, at + 0.18)
      tone.connect(gain).connect(audio.destination)
      tone.start(at)
      tone.stop(at + 0.2)
    }
  } catch {
    // No sound available.
  }
}
