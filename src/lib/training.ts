import type { AppDb } from './db/db'
import { programRows, type Program } from './db/programs'
import type { BadmintonLog, Exercise, SetLog, TrainingDay } from './db/schema'
import { newId } from './id'
import { parseDecimal } from './numbers'

// ---- Days ----

export interface Trained {
  day: string
  date: string
  at: string
}

/** The day already started today, otherwise the one after the most recently trained. */
export function suggestedDay(history: readonly Trained[], today: string, days: readonly string[]): string | null {
  let last: Trained | undefined
  for (const t of history) {
    if (t.date > today || !days.includes(t.day)) continue
    if (!last || t.date > last.date || (t.date === last.date && t.at > last.at)) last = t
  }
  if (!last) return days[0] ?? null
  if (last.date === today) return last.day
  return days[(days.indexOf(last.day) + 1) % days.length]!
}

export const byDayOrder = (a: TrainingDay, b: TrainingDay): number => a.order - b.order || a.id.localeCompare(b.id)

/** Null only when there are no days to train. */
export async function loadSuggestedDay(
  db: AppDb,
  today: string,
): Promise<{ day: TrainingDay; loggedToday: boolean } | null> {
  return db.transaction('r', db.exercises, db.setLogs, db.trainingDays, async () => {
    const days = (await db.trainingDays.toArray()).filter((d) => !d.archived).sort(byDayOrder)
    const ids = new Set(days.map((d) => d.id))
    const dayOf = new Map((await db.exercises.toArray()).filter((e) => ids.has(e.day)).map((e) => [e.id, e.day]))
    // Only the newest date with a visible day can decide the suggestion.
    const newest = await db.setLogs.where('date').belowOrEqual(today).reverse()
      .filter((l) => dayOf.has(l.exerciseId)).first()
    const logs = newest ? await db.setLogs.where('date').equals(newest.date).toArray() : []
    const history = logs.flatMap((l) => {
      const day = dayOf.get(l.exerciseId)
      return day ? [{ day, date: l.date, at: l.at }] : []
    })
    const id = suggestedDay(history, today, days.map((d) => d.id))
    const day = days.find((d) => d.id === id)
    return day ? { day, loggedToday: history.some((t) => t.date === today) } : null
  })
}

const nextDayOrder = async (db: AppDb) =>
  (await db.trainingDays.toArray()).reduce((max, d) => (d.archived ? max : Math.max(max, d.order + 1)), 0)

export function addDay(db: AppDb, name: string): Promise<void> {
  return db.transaction('rw', db.trainingDays, async () => {
    await db.trainingDays.add({ id: newId(), name, order: await nextDayOrder(db), archived: false })
  })
}

export async function renameDay(db: AppDb, id: string, name: string): Promise<void> {
  if (!(await db.trainingDays.update(id, { name }))) throw new Error('Day not found')
}

/** The last visible day stays, so that there is always something to train. */
export function setDayArchived(db: AppDb, id: string, archived: boolean): Promise<void> {
  return db.transaction('rw', db.trainingDays, async () => {
    const day = await db.trainingDays.get(id)
    if (!day || day.archived === archived) return
    if (archived && (await db.trainingDays.filter((d) => !d.archived).count()) < 2) throw new Error('Last day')
    await db.trainingDays.put({ ...day, archived, order: archived ? day.order : await nextDayOrder(db) })
  })
}

/**
 * Hides the current days and shows the program's. A program used before comes
 * back with the user's own names, exercises and history.
 */
export function applyProgram(db: AppDb, program: Program): Promise<void> {
  return db.transaction('rw', db.trainingDays, db.exercises, async () => {
    const known = new Map((await db.trainingDays.toArray()).map((d) => [d.id, d]))
    const { days, exercises } = programRows(program)
    await db.trainingDays.bulkPut([...known.values()].map((d) => ({ ...d, archived: true })))
    await db.trainingDays.bulkPut(days.map((d) => ({ ...d, name: known.get(d.id)?.name ?? d.name })))
    await db.exercises.bulkAdd(exercises.filter((e) => !known.has(e.day)))
  })
}

// ---- Sets ----

export interface Session {
  date: string
  /** Ordered by setIndex, never empty. */
  sets: SetLog[]
}

const bySetIndex = (a: SetLog, b: SetLog) => a.setIndex - b.setIndex

/** The latest session of an exercise strictly before the given date. */
export function lastSession(logs: readonly SetLog[], exerciseId: string, before: string): Session | null {
  let date = ''
  for (const l of logs) if (l.exerciseId === exerciseId && l.date < before && l.date > date) date = l.date
  if (!date) return null
  return { date, sets: logs.filter((l) => l.exerciseId === exerciseId && l.date === date).sort(bySetIndex) }
}

export interface Prefill {
  /** Null when there is nothing to go by: a weight is never invented. */
  weightKg: number | null
  reps: number
}

export function prefill(
  last: Session | null,
  todaySets: readonly SetLog[],
  setIndex: number,
  repMin: number,
): Prefill {
  const previous = (i: number) => last?.sets.find((s) => s.setIndex === i) ?? last?.sets.at(-1)
  const same = previous(setIndex)
  const first = todaySets.find((s) => s.setIndex === 0)
  // A changed weight on the first set carries over to the rest of today.
  const changed = first !== undefined && first.weightKg !== previous(0)?.weightKg
  return {
    weightKg: changed ? first.weightKg : (same?.weightKg ?? null),
    reps: same?.reps ?? repMin,
  }
}

const round2 = (n: number) => Math.round(n * 100) / 100

/** Weight to try next, or null when the last session did not earn more. */
export function suggestedWeight(
  exercise: Pick<Exercise, 'sets' | 'repMax' | 'incrementKg'>,
  last: Session | null,
): number | null {
  if (!last || exercise.incrementKg <= 0 || last.sets.length < exercise.sets) return null
  const top = Math.max(...last.sets.map((s) => s.weightKg))
  const earned = last.sets.every((s) => s.weightKg === top && s.reps >= exercise.repMax)
  return earned ? round2(top + exercise.incrementKg) : null
}

export const MAX_WEIGHT = 1000
export const MAX_REPS = 999

export function parseWeight(text: string): number | null {
  const n = parseDecimal(text)
  return n !== null && n <= MAX_WEIGHT && round2(n) === n ? n : null
}

export function parseReps(text: string): number | null {
  const n = parseDecimal(text)
  return n !== null && Number.isInteger(n) && n >= 1 && n <= MAX_REPS ? n : null
}

export const stepWeight = (value: number | null, step: number): number =>
  round2(Math.min(MAX_WEIGHT, Math.max(0, (value ?? 0) + step)))

export const stepReps = (value: number | null, step: number): number =>
  Math.min(MAX_REPS, Math.max(1, (value ?? 0) + step))

export type SetInput = Pick<SetLog, 'exerciseId' | 'date' | 'setIndex' | 'weightKg' | 'reps'>

/** Adds the set, or updates the one already saved at the same position. */
export function saveSet(db: AppDb, input: SetInput, now = new Date()): Promise<SetLog> {
  return db.transaction('rw', db.setLogs, async () => {
    const existing = await db.setLogs
      .where('[exerciseId+date]')
      .equals([input.exerciseId, input.date])
      .filter((s) => s.setIndex === input.setIndex)
      .first()
    const row: SetLog = { ...input, id: existing?.id ?? newId(), at: existing?.at ?? now.toISOString() }
    await db.setLogs.put(row)
    return row
  })
}

export const deleteSet = (db: AppDb, id: string): Promise<void> => db.setLogs.delete(id)

// ---- Exercises ----

export type ExerciseFields = Pick<
  Exercise,
  'name' | 'sets' | 'repMin' | 'repMax' | 'restSec' | 'incrementKg'
>
export type ExerciseForm = Record<keyof ExerciseFields, string>

export function parseExercise(form: ExerciseForm): { fields: ExerciseFields } | { error: string } {
  const name = form.name.trim()
  if (!name) return { error: 'Sisesta harjutuse nimi.' }
  const whole = (text: string, min: number, max: number) => {
    const n = parseDecimal(text)
    return n !== null && Number.isInteger(n) && n >= min && n <= max ? n : null
  }
  const sets = whole(form.sets, 1, 10)
  if (sets === null) return { error: 'Seeriaid peab olema 1–10.' }
  const repMin = whole(form.repMin, 1, 100)
  const repMax = whole(form.repMax, 1, 100)
  if (repMin === null || repMax === null) return { error: 'Kordusi peab olema 1–100.' }
  if (repMin > repMax) return { error: 'Väikseim korduste arv ei tohi olla suurimast suurem.' }
  const restSec = whole(form.restSec, 0, 900)
  if (restSec === null) return { error: 'Puhkus peab olema 0–900 sekundit.' }
  const incrementKg = parseWeight(form.incrementKg)
  if (incrementKg === null || incrementKg > 50) {
    return { error: 'Kaalu samm peab olema 0–50 kg. Oma keharaskusega on see 0.' }
  }
  return { fields: { name, sets, repMin, repMax, restSec, incrementKg } }
}

export const byOrder = (a: Exercise, b: Exercise): number => a.order - b.order || a.id.localeCompare(b.id)

async function activeExercises(db: AppDb, day: string): Promise<Exercise[]> {
  const rows = await db.exercises.where('day').equals(day).toArray()
  return rows.filter((e) => !e.archived).sort(byOrder)
}

const endOrder = async (db: AppDb, day: string) =>
  Math.max(-1, ...(await activeExercises(db, day)).map((e) => e.order)) + 1

export function addExercise(db: AppDb, day: string, fields: ExerciseFields): Promise<void> {
  return db.transaction('rw', db.exercises, async () => {
    await db.exercises.add({ ...fields, id: newId(), day, order: await endOrder(db, day), archived: false })
  })
}

export async function updateExercise(db: AppDb, id: string, fields: ExerciseFields): Promise<void> {
  if (!(await db.exercises.update(id, fields))) throw new Error('Exercise not found')
}

export function moveExercise(db: AppDb, id: string, step: -1 | 1): Promise<void> {
  return db.transaction('rw', db.exercises, async () => {
    const exercise = await db.exercises.get(id)
    if (!exercise) return
    const list = await activeExercises(db, exercise.day)
    const from = list.findIndex((e) => e.id === id)
    const to = from + step
    if (from < 0 || to < 0 || to >= list.length) return
    ;[list[from], list[to]] = [list[to]!, list[from]!]
    await db.exercises.bulkPut(list.map((e, order) => ({ ...e, order })))
  })
}

/** Archiving hides an exercise; restoring puts it at the end of its day. */
export function setArchived(db: AppDb, id: string, archived: boolean): Promise<void> {
  return db.transaction('rw', db.exercises, async () => {
    const exercise = await db.exercises.get(id)
    if (!exercise || exercise.archived === archived) return
    const order = archived ? exercise.order : await endOrder(db, exercise.day)
    await db.exercises.put({ ...exercise, archived, order })
  })
}

// ---- Own exercise, logged in one go ----

export interface CustomEntry {
  name: string
  sets: number
  reps: number
  weightKg: number
}

export function parseCustom(form: Record<'name' | 'sets' | 'reps' | 'weight', string>): { entry: CustomEntry } | { error: string } {
  const name = form.name.trim()
  if (!name) return { error: 'Kirjuta harjutuse nimi.' }
  const sets = parseReps(form.sets)
  if (sets === null || sets > 10) return { error: 'Seeriaid peab olema 1–10.' }
  const reps = parseReps(form.reps)
  if (reps === null) return { error: 'Sisesta korduste arv.' }
  const weightKg = form.weight.trim() ? parseWeight(form.weight) : 0
  if (weightKg === null) return { error: 'Sisesta kaal (0–1000, kuni 2 komakohta).' }
  return { entry: { name, sets, reps, weightKg } }
}

/** Saves finished sets; a name new to this day becomes one of its exercises. */
export function logCustom(db: AppDb, day: string, date: string, entry: CustomEntry, now = new Date()): Promise<void> {
  return db.transaction('rw', db.exercises, db.setLogs, async () => {
    const lower = entry.name.toLocaleLowerCase('et')
    const same = (await db.exercises.where('day').equals(day).toArray())
      .filter((e) => e.name.trim().toLocaleLowerCase('et') === lower)
    const known = same.find((e) => !e.archived) ?? same[0]
    const exercise: Exercise = known ?? {
      id: newId(), day, order: 0, name: entry.name, sets: entry.sets, repMin: entry.reps,
      repMax: entry.reps + 2, restSec: 120, incrementKg: 0, archived: true,
    }
    await db.exercises.put({
      ...exercise,
      order: exercise.archived ? await endOrder(db, day) : exercise.order,
      archived: false,
      // Zero marks a bodyweight exercise, which this no longer is.
      incrementKg: exercise.incrementKg || (entry.weightKg > 0 ? 2.5 : 0),
    })
    const done = await db.setLogs.where('[exerciseId+date]').equals([exercise.id, date]).toArray()
    const first = Math.max(-1, ...done.map((s) => s.setIndex)) + 1
    await db.setLogs.bulkAdd(Array.from({ length: entry.sets }, (_, i) => ({
      id: newId(), exerciseId: exercise.id, date, setIndex: first + i,
      weightKg: entry.weightKg, reps: entry.reps, at: now.toISOString(),
    })))
  })
}

// ---- Badminton ----

/** Minutes from "75", "1:15", "1 h 15 min" or "1,5 h"; null outside 1-600. */
export function parseMinutes(text: string): number | null {
  const t = text.trim().toLowerCase()
  const clock = /^(\d{1,2})\s*(?::|h|t)\s*([0-5]?\d)\s*(?:min|m)?$/.exec(t)
  const hours = /^(\d+(?:[.,]\d+)?)\s*(?:h|t|tundi?)$/.exec(t)
  const n = clock ? Number(clock[1]) * 60 + Number(clock[2])
    : hours ? Math.round(parseDecimal(hours[1]!)! * 60)
    : parseDecimal(t.replace(/\s*min$/, ''))
  return n !== null && Number.isInteger(n) && n >= 1 && n <= 600 ? n : null
}

export async function addBadminton(db: AppDb, date: string, minutes: number): Promise<void> {
  await db.badminton.add({ id: newId(), date, minutes })
}

export const deleteBadminton = (db: AppDb, id: string): Promise<void> => db.badminton.delete(id)

export async function restoreBadminton(db: AppDb, row: BadmintonLog): Promise<void> {
  await db.badminton.put(row)
}
