import type { Entry } from './training'

/** An exercise opened today, kept until midnight even without saved sets. */
export interface Started {
  at: string
  /** Missing when the last session gives the values. */
  plan?: Plan
}

export interface Plan {
  entry: Entry
  /** Sets already saved when it was started; the planned ones come after them. */
  from: number
}

export interface StartedToday {
  date: string
  items: Record<string, Started>
}

const KEY = 'paevik-trenn'

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null
const isNumberOrNull = (v: unknown) => v === null || typeof v === 'number'

function isStarted(v: unknown): boolean {
  if (!isRecord(v) || typeof v.at !== 'string') return false
  if (v.plan === undefined) return true
  if (!isRecord(v.plan) || typeof v.plan.from !== 'number' || !isRecord(v.plan.entry)) return false
  const { sets, reps, weightKg } = v.plan.entry
  return typeof sets === 'number' && isNumberOrNull(reps) && isNumberOrNull(weightKg)
}

export function parseStarted(text: string | null): StartedToday {
  try {
    const v: unknown = JSON.parse(text ?? '')
    if (isRecord(v) && typeof v.date === 'string' && isRecord(v.items) && Object.values(v.items).every(isStarted))
      return v as unknown as StartedToday
  } catch {
    // Nothing usable stored.
  }
  return { date: '', items: {} }
}

// iOS may close the app between sets, so this cannot live in memory alone.
// Storage can be blocked; then it only lasts until the app closes.
export function readStarted(): StartedToday {
  try {
    return parseStarted(localStorage.getItem(KEY))
  } catch {
    return parseStarted(null)
  }
}

export function writeStarted(value: StartedToday): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(value))
  } catch (err) {
    console.warn(err)
  }
}

/** Opens the exercises of a named workout in its order; those already open stay as they are. */
export function withOpened(value: StartedToday, today: string, ids: readonly string[], now = Date.now()): StartedToday {
  const added = ids.map((id, i) => [id, { at: new Date(now + i).toISOString() }] as const)
  return { date: today, items: { ...Object.fromEntries(added), ...(value.date === today ? value.items : {}) } }
}

let focusId: string | null = null

/** Opens a workout from another screen; the training screen then scrolls to it. */
export function openWorkout(today: string, ids: readonly string[]): void {
  writeStarted(withOpened(readStarted(), today, ids))
  focusId = ids[0] ?? null
  location.hash = '#/trenn'
}

export function takeFocus(): string | null {
  const id = focusId
  focusId = null
  return id
}
