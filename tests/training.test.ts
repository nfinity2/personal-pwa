import 'fake-indexeddb/auto'
import { get } from 'svelte/store'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { AppDb } from '../src/lib/db/db'
import { PROGRAMS, programRows } from '../src/lib/db/programs'
import { TABLES, type SetLog } from '../src/lib/db/schema'
import { addRest, formatClock, restEnd, secondsLeft, startRest, stopRest, unlockAudio, beep } from '../src/lib/restTimer'
import {
  logCustom, parseCustom, parseMinutes, addBadminton, addDay, addExercise, applyProgram, byDayOrder, renameDay, setDayArchived, deleteSet, lastSession, loadSuggestedDay, moveExercise, parseExercise,
  parseReps, parseWeight, prefill, saveSet, setArchived, stepWeight, suggestedDay, suggestedWeight,
  updateExercise, type Session,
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

describe('suggestedDay', () => {
  const at = '2026-12-20T10:00:00.000Z'
  const days = ['chest', 'back', 'lower', 'upper']
  it('starts with chest and rotates through the days', () => {
    expect(suggestedDay([], '2026-12-28', days)).toBe('chest')
    expect(suggestedDay([{ day: 'chest', date: '2026-12-20', at }], '2026-12-28', days)).toBe('back')
    expect(suggestedDay([{ day: 'upper', date: '2026-12-20', at }], '2026-12-28', days)).toBe('chest')
  })
  it('stays on the day logged today and ignores future dates', () => {
    const history = [
      { day: 'lower' as const, date: '2026-12-28', at },
      { day: 'upper' as const, date: '2027-01-05', at },
    ]
    expect(suggestedDay(history, '2026-12-28', days)).toBe('lower')
  })
  it('reads the history from the database', async () => {
    await db.setLogs.bulkAdd([set('2026-12-20', 0, 50, 8, 'back-0'), set('2026-12-10', 0, 50, 8)])
    expect(await loadSuggestedDay(db, '2026-12-28')).toMatchObject({ day: { id: 'lower' }, loggedToday: false })
    expect(await loadSuggestedDay(db, '2026-12-20')).toMatchObject({ day: { id: 'back' }, loggedToday: true })
  })
})

describe('own entries', () => {
  it('reads the form', () => {
    expect(parseCustom({ name: ' Kelk ', sets: '3', reps: '12', weight: '' })).toEqual({ entry: { name: 'Kelk', sets: 3, reps: 12, weightKg: 0 } })
    expect(parseCustom({ name: 'Kelk', sets: '3', reps: '12', weight: '42,5' })).toMatchObject({ entry: { weightKg: 42.5 } })
    for (const bad of [{ name: '' }, { sets: '11' }, { sets: '' }, { reps: '0' }, { weight: 'x' }])
      expect(parseCustom({ name: 'Kelk', sets: '3', reps: '12', weight: '', ...bad })).toHaveProperty('error')
  })

  it('creates the exercise once, appends sets and restores a hidden one', async () => {
    const own = () => db.exercises.filter((e) => e.name === 'Kelk').toArray()
    await logCustom(db, 'chest', '2026-12-28', { name: 'Kelk', sets: 2, reps: 12, weightKg: 0 })
    await setArchived(db, (await own())[0]!.id, true)
    await logCustom(db, 'chest', '2026-12-28', { name: 'kelk', sets: 1, reps: 8, weightKg: 40 })
    const [exercise, ...rest] = await own()
    expect(rest).toEqual([])
    expect(exercise).toMatchObject({ archived: false, incrementKg: 2.5, order: 4, sets: 2 })
    expect(TABLES.exercises!.isValid({ ...exercise! })).toBe(true)
    const sets = await db.setLogs.where('exerciseId').equals(exercise!.id).sortBy('setIndex')
    expect(sets.map((s) => [s.setIndex, s.weightKg, s.reps])).toEqual([[0, 0, 12], [1, 0, 12], [2, 40, 8]])
  })

  it.each([['75', 75], ['1:15', 75], ['1 h 15 min', 75], ['1,5 h', 90], ['45 min', 45], ['0', null], ['601', null], ['x', null], ['', null]])(
    'minutes %s', (text, n) => expect(parseMinutes(text)).toBe(n))
})

describe('programs', () => {
  const program = (id: string) => PROGRAMS.find((p) => p.id === id)!
  const visible = async () => (await db.trainingDays.toArray()).filter((d) => !d.archived).sort(byDayOrder).map((d) => d.name)

  it('have unique day ids and valid rows', () => {
    const ids = PROGRAMS.flatMap((p) => p.days.map((d) => d.id))
    expect(new Set(ids).size).toBe(ids.length)
    for (const p of PROGRAMS) {
      const { days, exercises } = programRows(p)
      expect(days.every((d) => TABLES.trainingDays!.isValid({ ...d }))).toBe(true)
      expect(exercises.every((e) => TABLES.exercises!.isValid({ ...e }))).toBe(true)
    }
  })

  it('switch and come back with own edits and history', async () => {
    await renameDay(db, 'chest', 'Minu rind')
    await updateExercise(db, 'chest-0', { name: 'Oma harjutus', sets: 3, repMin: 5, repMax: 8, restSec: 60, incrementKg: 5 })
    await db.setLogs.add(set('2026-12-20', 0, 60, 8))
    await applyProgram(db, program('home'))
    expect(await visible()).toEqual(['Päev A', 'Päev B'])
    expect((await loadSuggestedDay(db, '2026-12-28'))!.day.id).toBe('home-a')
    await applyProgram(db, program('split'))
    expect(await visible()).toEqual(['Minu rind', 'Selg', 'Alakeha', 'Ülakeha'])
    expect((await db.exercises.get('chest-0'))!.name).toBe('Oma harjutus')
    expect((await loadSuggestedDay(db, '2026-12-28'))!.day.id).toBe('back')
    expect(await db.exercises.where('day').equals('chest').count()).toBe(4)
  })

  it('add, hide and restore days, but never hide the last one', async () => {
    await addDay(db, 'Käed')
    expect((await visible()).at(-1)).toBe('Käed')
    await setDayArchived(db, 'chest', true)
    await setDayArchived(db, 'chest', false)
    expect((await visible()).at(-1)).toBe('Rind')
    await applyProgram(db, program('home'))
    await setDayArchived(db, 'home-a', true)
    await expect(setDayArchived(db, 'home-b', true)).rejects.toThrow()
  })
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
  const names = async () =>
    (await db.exercises.where('day').equals('chest').toArray())
      .filter((e) => !e.archived)
      .sort((a, b) => a.order - b.order)
      .map((e) => e.id)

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

  it('adds, moves, archives and restores exercises', async () => {
    const fields = { name: 'Uus', sets: 3, repMin: 8, repMax: 12, restSec: 0, incrementKg: 1 }
    await db.open()
    await addExercise(db, 'chest', fields)
    const added = (await names()).at(-1)!
    expect((await db.exercises.get(added))?.order).toBe(4)
    await moveExercise(db, added, -1)
    expect(await names()).toEqual(['chest-0', 'chest-1', 'chest-2', added, 'chest-3'])
    await moveExercise(db, 'chest-0', -1)
    await setArchived(db, 'chest-0', true)
    await setArchived(db, 'chest-0', false)
    expect(await names()).toEqual(['chest-1', 'chest-2', added, 'chest-3', 'chest-0'])
    await updateExercise(db, added, { ...fields, name: 'Teine' })
    await expect(updateExercise(db, 'puudub', fields)).rejects.toThrow()
    expect(await valid('exercises')).toBe(true)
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
