import type { AppDb } from './db/db'
import type { BadmintonLog, Exercise, SetLog, TrainingDay } from './db/schema'
import { newId } from './id'
import { parseDecimal } from './numbers'
import { nextWorkout } from './progress'
import { InputError } from './recipes'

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
  return db.transaction('rw', db.setLogs, db.exercises, async () => {
    const existing = await db.setLogs
      .where('[exerciseId+date]')
      .equals([input.exerciseId, input.date])
      .filter((s) => s.setIndex === input.setIndex)
      .first()
    const row: SetLog = { ...input, id: existing?.id ?? newId(), at: existing?.at ?? now.toISOString() }
    await db.setLogs.put(row)
    // Zero marks a bodyweight exercise, which one with a weight is not.
    if (input.weightKg > 0)
      await db.exercises.where('id').equals(input.exerciseId).filter((e) => !e.incrementKg).modify({ incrementKg: 2.5 })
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

export async function updateExercise(db: AppDb, id: string, fields: ExerciseFields): Promise<void> {
  if (!(await db.exercises.update(id, fields))) throw new Error('Exercise not found')
}

export async function setArchived(db: AppDb, id: string, archived: boolean): Promise<void> {
  if (!(await db.exercises.update(id, { archived }))) throw new Error('Exercise not found')
}

const sameName = (a: string, b: string) =>
  a.trim().toLocaleLowerCase('et') === b.trim().toLocaleLowerCase('et')

export interface KnownExercise {
  exercise: Exercise
  last: Session | null
}

/** Visible exercises, latest done first. Of two with one name only the latest is listed. */
export function knownExercises(
  exercises: readonly Exercise[], logs: readonly SetLog[], today: string,
): KnownExercise[] {
  const latest = new Map<string, string>()
  for (const l of logs) if (l.date <= today && l.date > (latest.get(l.exerciseId) ?? '')) latest.set(l.exerciseId, l.date)
  const date = (e: Exercise) => latest.get(e.id) ?? ''
  const sorted = exercises.filter((e) => !e.archived)
    .sort((a, b) => date(b).localeCompare(date(a)) || a.name.localeCompare(b.name, 'et'))
  return sorted
    .filter((e, i) => sorted.findIndex((o) => sameName(o.name, e.name)) === i)
    .map((exercise) => ({
      exercise,
      last: date(exercise) ? {
        date: date(exercise),
        sets: logs.filter((l) => l.exerciseId === exercise.id && l.date === date(exercise)).sort(bySetIndex),
      } : null,
    }))
}

// ---- Entering an exercise ----

export interface Entry {
  name: string
  sets: number
  /** Null when unknown before the first set, for example to failure. */
  reps: number | null
  weightKg: number | null
}

export function parseEntry(
  form: Record<'name' | 'sets' | 'reps' | 'weight', string>, done: boolean,
): { entry: Entry } | { error: string } {
  const name = form.name.trim()
  if (!name) return { error: 'Kirjuta harjutuse nimi.' }
  const sets = parseReps(form.sets)
  if (sets === null || sets > 10) return { error: 'Seeriaid peab olema 1–10.' }
  const reps = parseReps(form.reps)
  if (reps === null && (done || form.reps.trim())) return { error: 'Sisesta korduste arv.' }
  const weightKg = parseWeight(form.weight)
  if (weightKg === null && form.weight.trim()) return { error: 'Sisesta kaal (0–1000, kuni 2 komakohta).' }
  return { entry: { name, sets, reps, weightKg } }
}

/** The exercise with this name, brought back if hidden, or a new one. */
async function useExercise(db: AppDb, entry: Entry): Promise<Exercise> {
  const same = (await db.exercises.toArray()).filter((e) => sameName(e.name, entry.name))
  const logs = await db.setLogs.where('exerciseId').anyOf(same.map((e) => e.id)).toArray()
  const known = knownExercises(same, logs, '9999-12-31')[0]?.exercise ?? same[0]
  const exercise: Exercise = {
    ...(known ?? {
      id: newId(), day: 'own', order: 0, name: entry.name, repMin: Math.min(100, entry.reps ?? 8),
      repMax: entry.reps ? Math.min(100, entry.reps + 2) : 12, restSec: 120, incrementKg: 0,
    }),
    sets: entry.sets,
    archived: false,
  }
  // Zero marks a bodyweight exercise, which one with a weight is not.
  if (!exercise.incrementKg && entry.weightKg) exercise.incrementKg = 2.5
  await db.exercises.put(exercise)
  return exercise
}

/** Prepares the exercise for logging set by set and returns its id. */
export const startExercise = (db: AppDb, entry: Entry): Promise<string> =>
  db.transaction('rw', db.exercises, db.setLogs, async () => (await useExercise(db, entry)).id)

/** Saves all sets as done, after any sets already saved on that date. */
export function logDone(db: AppDb, date: string, entry: Entry, now = new Date()): Promise<string> {
  return db.transaction('rw', db.exercises, db.setLogs, async () => {
    const { id, incrementKg } = await useExercise(db, entry)
    // Rolls back, so that a forgotten weight is never saved as zero.
    if (entry.weightKg === null && incrementKg) throw new InputError('Sisesta kaal. Ilma raskuseta kirjuta 0.')
    const before = await db.setLogs.where('[exerciseId+date]').equals([id, date]).toArray()
    const first = Math.max(-1, ...before.map((s) => s.setIndex)) + 1
    await db.setLogs.bulkAdd(Array.from({ length: entry.sets }, (_, i) => ({
      id: newId(), exerciseId: id, date, setIndex: first + i,
      weightKg: entry.weightKg ?? 0, reps: entry.reps!, at: now.toISOString(),
    })))
    return id
  })
}

// ---- Own days ----

/** Saves a named list of exercises; the same name replaces the earlier list. */
export function saveDay(db: AppDb, name: string, exerciseIds: string[]): Promise<void> {
  return db.transaction('rw', db.trainingDays, async () => {
    const same = await db.trainingDays.filter((d) => sameName(d.name, name)).first()
    await db.trainingDays.put({ id: same?.id ?? newId(), name: name.trim(), exerciseIds: [...exerciseIds] })
  })
}

/** Adds a workout from a friend. Exercises the user already has keep their own settings. */
export function addWorkout(db: AppDb, name: string, list: { name: string; sets: number }[]): Promise<string> {
  return db.transaction('rw', db.trainingDays, db.exercises, db.setLogs, async () => {
    const own = knownExercises(await db.exercises.toArray(), [], '')
    const ids: string[] = []
    for (const { name, sets } of list) {
      const same = own.find((k) => sameName(k.exercise.name, name))?.exercise
      ids.push(same?.id ?? (await useExercise(db, { name, sets, reps: null, weightKg: null })).id)
    }
    // An own workout with the same name is not replaced.
    const taken = (await db.trainingDays.toArray()).map((d) => d.name)
    let free = name
    for (let n = 2; taken.some((t) => sameName(t, free)); n++) free = `${name} ${n}`
    await db.trainingDays.add({ id: newId(), name: free, exerciseIds: [...new Set(ids)] })
    return free
  })
}

export const deleteDay = (db: AppDb, id: string): Promise<void> => db.trainingDays.delete(id)

/** Exercises of the day that still exist and are not hidden. */
export const exercisesOf = (day: TrainingDay, exercises: readonly Exercise[]): Exercise[] =>
  day.exerciseIds.flatMap((id) => exercises.find((e) => e.id === id && !e.archived) ?? [])

/** The workout to offer next, with its exercises. */
export async function loadNextWorkout(db: AppDb, today: string): Promise<{ name: string; exercises: Exercise[] } | null> {
  const exercises = await db.exercises.toArray()
  const days = (await db.trainingDays.toArray())
    .map((d) => ({ ...d, exerciseIds: exercisesOf(d, exercises).map((e) => e.id) }))
  if (!days.length) return null
  const day = nextWorkout(days, await db.setLogs.toArray(), today)
  return day && { name: day.name, exercises: exercisesOf(day, exercises) }
}

/** Names of the exercises on the latest training date up to today. */
export async function loadLastWorkout(db: AppDb, today: string): Promise<{ date: string; names: string[] } | null> {
  const newest = await db.setLogs.where('date').belowOrEqual(today).last()
  if (!newest) return null
  const logs = await db.setLogs.where('date').equals(newest.date).toArray()
  const ids = [...new Set(logs.sort((a, b) => (a.at < b.at ? -1 : 1)).map((l) => l.exerciseId))]
  const names = (await db.exercises.bulkGet(ids)).flatMap((e) => (e ? [e.name] : []))
  return { date: newest.date, names }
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
