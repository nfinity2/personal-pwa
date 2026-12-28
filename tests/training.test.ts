import 'fake-indexeddb/auto'
import { get } from 'svelte/store'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { AppDb } from '../src/lib/db/db'
import { TABLES, type SetLog } from '../src/lib/db/schema'
import { addRest, formatClock, restEnd, secondsLeft, startRest, stopRest, unlockAudio, beep } from '../src/lib/restTimer'
import { parseStarted } from '../src/lib/started'
import {
  addBadminton, deleteSet, exercisesOf, knownExercises, lastSession, loadLastWorkout, logDone, parseEntry, parseExercise,
  parseMinutes, parseReps, parseWeight, prefill, saveDay, saveSet, setArchived, startExercise, stepWeight, suggestedWeight,
  type Session,
} from '../src/lib/training'

let db: AppDb
beforeEach(() => void (db = new AppDb('training-test')))
afterEach(() => db.delete())

const set = (date: string, setIndex: number, weightKg: number, reps: number, exerciseId = 'chest-0'): SetLog => ({
  id: `${exerciseId}-${date}-${setIndex}`, exerciseId, date, setIndex, weightKg, reps,
  at: `${date}T10:0${setIndex}:00.000Z`,
})
const session = (...sets: [number, number][]): Session => ({
  date: '2026-12-20',
  sets: sets.map(([w, r], i) => set('2026-12-20', i, w, r)),
})

describe('own entries', () => {
  const form = { name: ' Kelk ', sets: '3', reps: '12', weight: '' }
  const entry = { name: 'Kelk', sets: 2, reps: 12, weightKg: 0 }

  it('reads the form', () => {
    expect(parseEntry(form, true)).toEqual({ entry: { name: 'Kelk', sets: 3, reps: 12, weightKg: null } })
    expect(parseEntry({ ...form, weight: '42,5' }, true)).toMatchObject({ entry: { weightKg: 42.5 } })
    expect(parseEntry({ ...form, reps: '' }, false)).toMatchObject({ entry: { reps: null } })
    for (const bad of [{ name: '' }, { sets: '11' }, { sets: '' }, { reps: '' }, { reps: '0' }, { weight: 'x' }])
      expect(parseEntry({ ...form, ...bad }, true)).toHaveProperty('error')
    expect(parseEntry({ ...form, reps: 'x' }, false)).toHaveProperty('error')
  })

  it('creates the exercise once, appends sets and restores a hidden one', async () => {
    const id = await logDone(db, '2026-12-28', entry)
    await setArchived(db, id, true)
    expect(await logDone(db, '2026-12-28', { name: 'kelk', sets: 1, reps: 8, weightKg: 40 })).toBe(id)
    const exercise = (await db.exercises.get(id))!
    expect(await db.exercises.count()).toBe(1)
    expect(exercise).toMatchObject({ name: 'Kelk', archived: false, incrementKg: 2.5, sets: 1 })
    expect(TABLES.exercises!.isValid({ ...exercise })).toBe(true)
    const sets = await db.setLogs.where('exerciseId').equals(id).sortBy('setIndex')
    expect(sets.map((s) => [s.setIndex, s.weightKg, s.reps])).toEqual([[0, 0, 12], [1, 0, 12], [2, 40, 8]])
  })

  it('asks for a forgotten weight and changes nothing', async () => {
    const id = await logDone(db, '2026-12-28', { ...entry, weightKg: 40 })
    await expect(logDone(db, '2026-12-28', { ...entry, sets: 5, weightKg: null })).rejects.toThrow('kaal')
    expect([await db.setLogs.count(), (await db.exercises.get(id))!.sets]).toEqual([2, 2])
    await logDone(db, '2026-12-28', { ...entry, name: 'Kätekõverdused', reps: 150, weightKg: null })
    expect(await db.setLogs.filter((l) => l.weightKg === 0).count()).toBe(2)
    expect(await db.exercises.filter((e) => e.repMax === 100).count()).toBe(1)
  })

  it('a weight saved later makes a bodyweight exercise weighted', async () => {
    const id = await startExercise(db, { ...entry, weightKg: null })
    await saveSet(db, { exerciseId: id, date: '2026-12-28', setIndex: 0, weightKg: 0, reps: 5 })
    expect((await db.exercises.get(id))!.incrementKg).toBe(0)
    await saveSet(db, { exerciseId: id, date: '2026-12-28', setIndex: 1, weightKg: 10, reps: 5 })
    expect((await db.exercises.get(id))!.incrementKg).toBe(2.5)
  })

  it('reads back what was started and ignores broken storage', () => {
    const value = { date: '2026-12-28', items: { a: { at: 'x', plan: { entry, from: 2 } }, b: { at: 'y' } } }
    expect(parseStarted(JSON.stringify(value))).toEqual(value)
    for (const bad of [null, '', '{', '[]', '{"date":"x","items":{"a":{"at":"x","plan":{}}}}'])
      expect(parseStarted(bad)).toEqual({ date: '', items: {} })
  })

  it('starting saves no sets', async () => {
    const id = await startExercise(db, { ...entry, reps: null, weightKg: null })
    expect(await db.setLogs.count()).toBe(0)
    expect(TABLES.exercises!.isValid({ ...(await db.exercises.get(id))! })).toBe(true)
  })

  it('remembers an own day, replaces it by name and skips hidden exercises', async () => {
    const a = await startExercise(db, entry)
    const b = await startExercise(db, { ...entry, name: 'Kükk' })
    await saveDay(db, 'Jalad', [a])
    await saveDay(db, ' jalad', [b, a])
    const [day, ...rest] = await db.trainingDays.toArray()
    expect(rest).toEqual([])
    expect(TABLES.trainingDays!.isValid({ ...day! })).toBe(true)
    await setArchived(db, a, true)
    expect(exercisesOf(day!, await db.exercises.toArray()).map((e) => e.name)).toEqual(['Kükk'])
  })

  it('lists known exercises by the latest session, one per name', async () => {
    await logDone(db, '2026-12-20', entry)
    await logDone(db, '2026-12-27', { ...entry, name: 'Kükk', weightKg: 60 })
    const twin = { ...(await db.exercises.filter((e) => e.name === 'Kelk').first())!, id: 'twin' }
    await db.exercises.add(twin)
    const list = knownExercises(await db.exercises.toArray(), await db.setLogs.toArray(), '2026-12-28')
    expect(list.map((k) => [k.exercise.name, k.last?.date, k.last?.sets.length])).toEqual([['Kükk', '2026-12-27', 2], ['Kelk', '2026-12-20', 2]])
    expect(await loadLastWorkout(db, '2026-12-28')).toEqual({ date: '2026-12-27', names: ['Kükk'] })
    expect(await loadLastWorkout(db, '2026-12-19')).toBeNull()
  })

  it.each([['75', 75], ['1:15', 75], ['1 h 15 min', 75], ['1,5 h', 90], ['45 min', 45], ['0', null], ['601', null], ['x', null], ['', null]])(
    'minutes %s', (text, n) => expect(parseMinutes(text)).toBe(n))
})

describe('prefill', () => {
  it('takes the same set of the last earlier session, else its last set', () => {
    const logs = [set('2026-12-10', 0, 40, 5), set('2026-12-20', 1, 55, 7), set('2026-12-20', 0, 60, 9), set('2026-12-28', 0, 99, 1)]
    const last = lastSession(logs, 'chest-0', '2026-12-28')
    expect(last?.date).toBe('2026-12-20')
    expect(prefill(last, [], 0, 6)).toEqual({ weightKg: 60, reps: 9 })
    expect(prefill(last, [], 1, 6)).toEqual({ weightKg: 55, reps: 7 })
    expect(prefill(last, [], 2, 6)).toEqual({ weightKg: 55, reps: 7 })
  })
  it('follows a changed first set and never invents a weight', () => {
    const last = session([60, 9], [55, 7])
    expect(prefill(last, [set('2026-12-28', 0, 60, 8)], 1, 6).weightKg).toBe(55)
    expect(prefill(last, [set('2026-12-28', 0, 62.5, 8)], 1, 6)).toEqual({ weightKg: 62.5, reps: 7 })
    expect(prefill(null, [], 0, 6)).toEqual({ weightKg: null, reps: 6 })
    expect(prefill(null, [set('2026-12-28', 0, 0, 8)], 1, 6).weightKg).toBe(0)
  })
})

describe('progression', () => {
  const ex = { sets: 2, repMax: 10, incrementKg: 2.5 }
  it('suggests more weight only when every set reached the top of the range', () => {
    expect(suggestedWeight(ex, session([60, 10], [60, 11]))).toBe(62.5)
    expect(suggestedWeight(ex, session([60, 10], [60, 9]))).toBeNull()
    expect(suggestedWeight(ex, session([60, 10], [55, 12]))).toBeNull()
    expect(suggestedWeight(ex, session([60, 10]))).toBeNull()
    expect(suggestedWeight(ex, null)).toBeNull()
  })
  it('has no floating point noise', () => {
    expect(suggestedWeight({ ...ex, incrementKg: 0.2 }, session([0.1, 10], [0.1, 10]))).toBe(0.3)
    expect(stepWeight(0.1, 0.2)).toBe(0.3)
    expect(stepWeight(1, -2.5)).toBe(0)
  })
  it('parses typed values', () => {
    expect(parseWeight('62,5')).toBe(62.5)
    expect(parseWeight('62.25')).toBe(62.25)
    expect(parseWeight('0')).toBe(0)
    expect(parseWeight('1,234')).toBeNull()
    expect(parseWeight('')).toBeNull()
    expect(parseReps('8')).toBe(8)
    expect(parseReps('8,5')).toBeNull()
    expect(parseReps('0')).toBeNull()
  })
})

describe('database writes', () => {
  const valid = async (table: 'setLogs' | 'exercises' | 'badminton') =>
    (await db.table(table).toArray()).every((row) => TABLES[table]!.isValid(row))

  it('saves one row per position and removes it on undo', async () => {
    const input = { exerciseId: 'chest-0', date: '2026-12-28', setIndex: 0, weightKg: 60, reps: 8 }
    const first = await saveSet(db, input, new Date('2026-12-28T10:00:00Z'))
    const second = await saveSet(db, { ...input, reps: 9 })
    expect(second).toEqual({ ...first, reps: 9 })
    expect(await db.setLogs.count()).toBe(1)
    expect(await valid('setLogs')).toBe(true)
    await deleteSet(db, first.id)
    expect(await db.setLogs.count()).toBe(0)
  })

  it('logs badminton', async () => {
    await addBadminton(db, '2026-12-28', 90)
    expect(await valid('badminton')).toBe(true)
  })

  it('rejects a rep range that is the wrong way round', () => {
    const form = { name: 'X', sets: '2', repMin: '10', repMax: '8', restSec: '120', incrementKg: '2,5' }
    expect(parseExercise(form)).toHaveProperty('error')
    expect(parseExercise({ ...form, repMax: '10' })).toHaveProperty('fields')
  })
})

describe('rest timer', () => {
  it('keeps an end time', () => {
    stopRest()
    startRest(0, 1000)
    expect(get(restEnd)).toBeNull()
    startRest(120, 1000)
    expect(get(restEnd)).toBe(121_000)
    addRest(30, 2000)
    expect(get(restEnd)).toBe(151_000)
    addRest(30, 200_000)
    expect(get(restEnd)).toBe(230_000)
    expect(secondsLeft(151_000, 2500)).toBe(149)
    expect(secondsLeft(151_000, 999_999)).toBe(0)
    expect(formatClock(125)).toBe('2:05')
    stopRest()
  })
  it('never throws without audio', () => {
    expect(() => { unlockAudio(); beep() }).not.toThrow()
  })
})
