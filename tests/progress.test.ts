import { describe, expect, it } from 'vitest'
import type { SetLog } from '../src/lib/db/schema'
import { backupDue, exerciseProgress, nextWorkout, niceScale } from '../src/lib/progress'
import { withOpened } from '../src/lib/started'

const log = (exerciseId: string, date: string, weightKg = 50, reps = 8, setIndex = 0): SetLog => ({
  id: `${exerciseId}${date}${setIndex}`, exerciseId, date, setIndex, weightKg, reps, at: `${date}T10:00:00.000Z`,
})

describe('exerciseProgress', () => {
  it('takes the best set of each day and the first best overall', () => {
    const logs = [log('a', '2026-12-20', 60, 8), log('a', '2026-12-10', 50, 8, 1), log('a', '2026-12-10', 55, 5), log('a', '2026-12-24', 60, 8), log('b', '2026-12-24', 99), log('a', '2027-01-01', 90)]
    const p = exerciseProgress(logs, 'a', '2026-12-28')!
    expect(p.unit).toBe('kg')
    expect(p.points).toEqual([{ date: '2026-12-10', value: 55 }, { date: '2026-12-20', value: 60 }, { date: '2026-12-24', value: 60 }])
    expect(p.best.date).toBe('2026-12-20')
  })
  it('counts reps for bodyweight exercises', () => {
    expect(exerciseProgress([log('a', '2026-12-10', 0, 9), log('a', '2026-12-10', 0, 12, 1)], 'a', '2026-12-28')).toMatchObject({
      unit: 'krd', points: [{ value: 12 }],
    })
    expect(exerciseProgress([], 'a', '2026-12-28')).toBeNull()
  })
})

it.each([[[50, 60]], [[72.4, 72.6]], [[60, 60]], [[0, 0]], [[1, 1000]], [[2.5, 5]]])('scale of %j is round and covers the data', (values) => {
  const { min, max, ticks } = niceScale(values)
  expect(min).toBeLessThanOrEqual(Math.min(...values))
  expect(max).toBeGreaterThanOrEqual(Math.max(...values))
  expect(ticks.length).toBeGreaterThanOrEqual(3)
  expect(ticks.length).toBeLessThanOrEqual(6)
  expect(ticks.every((t) => String(t).length <= 5)).toBe(true)
})

describe('nextWorkout', () => {
  const days = [
    { id: 'r', name: 'Rind', exerciseIds: ['a', 'b'] }, { id: 'j', name: 'Jalad', exerciseIds: ['c', 'd'] },
    { id: 's', name: 'Selg', exerciseIds: ['e'] }, { id: 'x', name: 'A tühi', exerciseIds: [] },
  ]
  const name = (logs: SetLog[], today = '2026-12-28') => nextWorkout(days, logs, today)?.name
  it('offers the one that has waited longest', () => {
    expect(name([])).toBe('Jalad')
    expect(name([log('c', '2026-12-20')])).toBe('Rind')
    const all = [log('c', '2026-12-20'), log('a', '2026-12-22'), log('b', '2026-12-22'), log('e', '2026-12-18')]
    expect(name(all)).toBe('Selg')
    expect(name([...all, log('e', '2026-12-24')])).toBe('Jalad')
  })
  it('offers nothing after a workout today', () => {
    expect(name([log('a', '2026-12-28')])).toBeUndefined()
    expect(name([log('own', '2026-12-28')])).toBe('Jalad')
    expect(nextWorkout([], [], '2026-12-28')).toBeNull()
  })
})

it.each([
  [null, null, false], [null, '2026-12-27', false], [null, '2026-12-25', true],
  ['2026-12-14', '2026-10-01', false], ['2026-12-13', '2026-10-01', true], ['2026-12-01', null, false],
])('backup of %s with first entry %s is due: %s', (last, first, due) => expect(backupDue(last, first, '2026-12-28')).toBe(due))

it('opening a workout keeps what is already open and drops yesterday', () => {
  const kept = { at: 'x', plan: { entry: { name: 'A', sets: 1, reps: 1, weightKg: 1 }, from: 0 } }
  const opened = withOpened({ date: '2026-12-28', items: { a: kept } }, '2026-12-28', ['a', 'b'], 0)
  expect(opened.items.a).toBe(kept)
  expect(Object.keys(opened.items).sort()).toEqual(['a', 'b'])
  expect(Object.keys(withOpened({ date: '2026-12-27', items: { z: kept } }, '2026-12-28', ['b'], 0).items)).toEqual(['b'])
})
