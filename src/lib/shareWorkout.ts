/** A workout as text that a friend can read, or paste into their own app. */
import type { AppDb } from './db/db'
import type { Exercise } from './db/schema'
import { InputError } from './recipes'
import { addWorkout } from './training'

export interface SharedWorkout {
  name: string
  exercises: { name: string; sets: number }[]
}

const TITLE = 'Päeviku trenn:'
const MAX_EXERCISES = 30

/** Names and sets only: weights and results stay private. */
export const workoutText = (name: string, exercises: readonly Exercise[], url: string): string =>
  [
    `${TITLE} ${name}`,
    ...exercises.map((e) => `${e.name}, ${e.sets} ${e.sets === 1 ? 'seeria' : 'seeriat'}`),
    '',
    `Kopeeri see tekst ja vali Päevikus Trenn, Lisa sõbra trenn. ${url}`,
  ].join('\n')

export function parseWorkout(text: string): SharedWorkout | null {
  const lines = text.split('\n').map((l) => l.trim())
  const start = lines.findIndex((l) => l.toLocaleLowerCase('et').startsWith(TITLE.toLocaleLowerCase('et')))
  const name = lines[start]?.slice(TITLE.length).trim().slice(0, 24).trim()
  if (!name) return null
  const exercises = lines.slice(start + 1).flatMap((line) => {
    const found = /^(.*\S)\s*,\s*(\d{1,2})\s+seeriat?$/i.exec(line)
    const sets = Number(found?.[2])
    return found && sets >= 1 && sets <= 10 ? [{ name: found[1]!.slice(0, 60), sets }] : []
  })
  return exercises.length ? { name, exercises: exercises.slice(0, MAX_EXERCISES) } : null
}

/** Returns the name it was saved under. */
export async function importWorkout(db: AppDb, text: string): Promise<string> {
  const workout = parseWorkout(text)
  if (!workout) throw new InputError('Trenni ei leidnud. Kleebi kogu sõnum, mille sõber saatis.')
  return addWorkout(db, workout.name, workout.exercises)
}
