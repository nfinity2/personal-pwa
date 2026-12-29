import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createBackup, parseBackup } from '../src/lib/db/backup'
import { AppDb } from '../src/lib/db/db'
import type { SetLog } from '../src/lib/db/schema'
import { updateSettings } from '../src/lib/db/settings'
import { createPlan, eatRecipe, finishShopping, loadPlan, savePrice } from '../src/lib/food'
import { addRecipeToList } from '../src/lib/goods'
import { exerciseProgress, history, isRecord } from '../src/lib/progress'
import { weekAverage } from '../src/lib/profile'

const MON = '2027-01-04'
let db: AppDb
beforeEach(() => void (db = new AppDb('eating-test')))
afterEach(async () => {
  parseBackup(JSON.stringify(await createBackup(db)))
  await db.delete()
})
const amount = async (id: string) => (await db.pantry.get(id))?.amount ?? 0
const priceAll = async () => {
  let cents = 100
  for (const p of await db.packages.toArray()) await savePrice(db, p.id, (cents += 7), MON)
}

describe('eating', () => {
  it('takes a recipe from the pantry and puts back only what was there', async () => {
    await db.pantry.bulkPut([{ ingredientId: 'munad', amount: 10, updated: MON }, { ingredientId: 'rukkileib', amount: 40, updated: MON }])
    const undo = await eatRecipe(db, 'munapuder', MON)
    expect([await amount('munad'), await amount('rukkileib')]).toEqual([7, 0])
    await undo!()
    expect([await amount('munad'), await amount('rukkileib')]).toEqual([10, 40])
  })
  it('changes nothing when the pantry has none of it', async () =>
    expect(await eatRecipe(db, 'mannapuder', MON)).toBeNull())
  it('marks a planned dinner cooked, once', async () => {
    await priceAll()
    await createPlan(db, MON)
    const dinner = async () => (await loadPlan(db, MON))!.dinners[0]!
    const undo = await eatRecipe(db, (await dinner()).recipeId, MON)
    expect((await dinner()).used).not.toBeNull()
    await undo!()
    expect((await dinner()).used).toBeNull()
  })
})

it('does not count food for planned dinners as free for breakfast', async () => {
  await priceAll()
  await updateSettings(db, { coffeeMilk: false })
  const today = new Date()
  const { mondayOf } = await import('../src/lib/food')
  const { localDate, addDays } = await import('../src/lib/dates')
  const next = addDays(mondayOf(localDate(today)), 7)
  await db.plans.put({
    weekStart: next, createdAt: today.toISOString(), store: 'rimi', budgetCents: null, totalCents: 0, coffeeMilkMl: 0,
    coffeeMilkSettled: true, dinners: [{ date: next, recipeId: 'kartulipann', used: null }],
  })
  await db.pantry.put({ ingredientId: 'munad', amount: 6, updated: MON })
  expect(await addRecipeToList(db, 'munapuder')).toContain('Munad')
  await db.shopping.clear()
  await db.pantry.put({ ingredientId: 'munad', amount: 7, updated: MON })
  expect(await addRecipeToList(db, 'munapuder')).not.toContain('Munad')
})

it('plans quickly even when every dinner is allowed and priced', async () => {
  await priceAll()
  await updateSettings(db, { minDinnerKcal: 1 })
  const result = await createPlan(db, MON)
  expect(result.status).toBe('ok')
  await db.shopping.toCollection().modify({ checked: true })
  await finishShopping(db, MON)
})

describe('records and history', () => {
  const log = (date: string, setIndex: number, weightKg: number, reps: number): SetLog =>
    ({ id: `${date}${setIndex}`, exerciseId: 'a', date, setIndex, weightKg, reps, at: `${date}T10:0${setIndex}:00.000Z` })
  const first = [log('2026-12-01', 0, 60, 6), log('2026-12-01', 1, 60, 5)]
  it.each([
    [60, 9, true], [62.5, 1, true], [60, 6, false], [55, 8, false], [55, 12, true], [57.5, 13, false], [55, 6, false], [30, 30, false],
  ])('%f kg x %i: %s', (weight, reps, expected) => {
    const set = log('2026-12-05', 0, weight, reps)
    expect(isRecord(set, [...first, set])).toBe(expected)
  })
  it('gives no record in the first session, and only one for equal sets', () => {
    expect(first.some((s) => isRecord(s, first))).toBe(false)
    const sets = [log('2026-12-05', 0, 60, 9), log('2026-12-05', 1, 60, 9)]
    expect(sets.map((s) => isRecord(s, [...first, ...sets]))).toEqual([true, false])
  })
  it('shows more reps as progress in the estimate', () => {
    const p = exerciseProgress([...first, log('2026-12-05', 0, 60, 9), log('2026-12-06', 0, 40, 20)], 'a', '2026-12-28')!
    expect(p.points.map((x) => x.value)).toEqual([60, 60, 40])
    expect(p.estimates).toEqual([{ date: '2026-12-01', value: 72 }, { date: '2026-12-05', value: 78 }])
  })
  it('lists past days, latest first', () => {
    const b = { ...log('2026-12-05', 0, 1, 1), id: 'b', exerciseId: 'b', at: '2026-12-05T09:00:00.000Z' }
    expect(history([...first, log('2026-12-05', 0, 60, 9), b])).toEqual([
      { date: '2026-12-05', exerciseIds: ['b', 'a'], sets: 2 }, { date: '2026-12-01', exerciseIds: ['a'], sets: 2 },
    ])
  })
})

it('averages body weight over seven days', () => {
  const logs = [{ date: '2026-12-21', kg: 90 }, { date: '2026-12-22', kg: 72 }, { date: '2026-12-28', kg: 73 }, { date: '2026-12-29', kg: 10 }]
  expect(weekAverage(logs, '2026-12-28')).toBe(72.5)
  expect(weekAverage([], '2026-12-28')).toBeNull()
})
