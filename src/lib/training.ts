import type { AppDb } from './db/db'
import { WORKOUT_DAYS, type BadmintonLog, type Exercise, type SetLog, type WorkoutDay } from './db/schema'
import { newId } from './id'
import { parseDecimal } from './numbers'

export const DAY_LABELS: Record<WorkoutDay, string> = {
  chest: 'Rind',
  back: 'Selg',
  lower: 'Alakeha',
  upper: 'Ülakeha',
}

export interface Trained {
  day: WorkoutDay
  date: string
  at: string
}

/** The day already started today, otherwise the one after the most recently trained. */
export function suggestedDay(history: readonly Trained[], today: string): WorkoutDay {
  let last: Trained | undefined
  for (const t of history) {
    if (t.date > today) continue
    if (!last || t.date > last.date || (t.date === last.date && t.at > last.at)) last = t
  }
  if (!last) return WORKOUT_DAYS[0]
  if (last.date === today) return last.day
  return WORKOUT_DAYS[(WORKOUT_DAYS.indexOf(last.day) + 1) % WORKOUT_DAYS.length]!
}

export async function loadSuggestedDay(
  db: AppDb,
  today: string,
): Promise<{ day: WorkoutDay; loggedToday: boolean }> {
  return db.transaction('r', db.exercises, db.setLogs, async () => {
    const dayOf = new Map((await db.exercises.toArray()).map((e) => [e.id, e.day]))
    // Only the newest date can decide the suggestion.
    const newest = await db.setLogs.where('date').belowOrEqual(today).reverse().first()
    const logs = newest ? await db.setLogs.where('date').equals(newest.date).toArray() : []
    const history = logs.flatMap((l) => {
      const day = dayOf.get(l.exerciseId)
      return day ? [{ day, date: l.date, at: l.at }] : []
    })
    return {
      day: suggestedDay(history, today),
      loggedToday: history.some((t) => t.date === today),
    }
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
  if (incrementKg === null || incrementKg <= 0 || incrementKg > 50) {
    return { error: 'Kaalu samm peab olema üle 0 ja kuni 50 kg.' }
  }
  return { fields: { name, sets, repMin, repMax, restSec, incrementKg } }
}

export const byOrder = (a: Exercise, b: Exercise): number => a.order - b.order || a.id.localeCompare(b.id)

async function activeExercises(db: AppDb, day: WorkoutDay): Promise<Exercise[]> {
  const rows = await db.exercises.where('day').equals(day).toArray()
  return rows.filter((e) => !e.archived).sort(byOrder)
}

const endOrder = async (db: AppDb, day: WorkoutDay) =>
  Math.max(-1, ...(await activeExercises(db, day)).map((e) => e.order)) + 1

export function addExercise(db: AppDb, day: WorkoutDay, fields: ExerciseFields): Promise<void> {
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

// ---- Badminton ----

export async function addBadminton(db: AppDb, date: string, minutes: number): Promise<void> {
  await db.badminton.add({ id: newId(), date, minutes })
}

export const deleteBadminton = (db: AppDb, id: string): Promise<void> => db.badminton.delete(id)

export async function restoreBadminton(db: AppDb, row: BadmintonLog): Promise<void> {
  await db.badminton.put(row)
}
