/** What was eaten: one kcal total per day, and the entries that were added to it by tapping. */
import { addDays } from './dates'
import type { AppDb } from './db/db'
import type { Eaten } from './db/schema'
import { InputError } from './inputError'
import { parseDecimal } from './numbers'
import { newId } from './id'

export const dinnerEntryId = (date: string): string => `dinner-${date}`

/** Adds the entry and its kcal to the day. An entry with the same id is not counted twice. */
export async function addEntry(db: AppDb, entry: Eaten): Promise<void> {
  if (await db.eaten.get(entry.id)) return
  const kcal = (await db.dayLogs.get(entry.date))?.kcal ?? 0
  await db.eaten.add(entry)
  await db.dayLogs.put({ date: entry.date, kcal: kcal + entry.kcal })
}

/** Removes the entry and its kcal. Returns it, or undefined when it was already gone. */
export async function dropEntry(db: AppDb, id: string): Promise<Eaten | undefined> {
  const entry = await db.eaten.get(id)
  if (!entry) return undefined
  await db.eaten.delete(id)
  const kcal = Math.max(0, ((await db.dayLogs.get(entry.date))?.kcal ?? 0) - entry.kcal)
  // Nothing left means "not entered", which is different from eating nothing.
  if (!kcal && !(await db.eaten.where('date').equals(entry.date).count())) await db.dayLogs.delete(entry.date)
  else await db.dayLogs.put({ date: entry.date, kcal })
  return entry
}

/** Adds a typed number of kcal to the day. */
export function addKcal(db: AppDb, date: string, text: string, now = new Date()): Promise<void> {
  const kcal = parseDecimal(text)
  if (kcal === null || !Number.isInteger(kcal) || kcal < 1 || kcal > 10000)
    return Promise.reject(new InputError('Sisesta kalorid täisarvuna, näiteks 600.'))
  return db.transaction('rw', db.eaten, db.dayLogs, () =>
    addEntry(db, { id: newId(), date, name: '', kcal, protein: 0, used: [], at: now.toISOString() }))
}

export interface Day {
  date: string
  /** Null when nothing was entered. */
  kcal: number | null
}

/** The last seven days, today last. */
export async function loadWeek(db: AppDb, today: string): Promise<Day[]> {
  const from = addDays(today, -6)
  const logs = new Map((await db.dayLogs.where('date').between(from, today, true, true).toArray()).map((d) => [d.date, d.kcal]))
  return Array.from({ length: 7 }, (_, i) => addDays(from, i)).map((date) => ({ date, kcal: logs.get(date) ?? null }))
}

/** Mean of the finished days that have an entry: today is still open. */
export function averageKcal(week: readonly Day[], today: string): { kcal: number; days: number } | null {
  const done = week.filter((d) => d.date < today && d.kcal !== null)
  if (!done.length) return null
  return { kcal: Math.round(done.reduce((sum, d) => sum + d.kcal!, 0) / done.length), days: done.length }
}
