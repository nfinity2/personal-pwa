import 'fake-indexeddb/auto'
import Dexie from 'dexie'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createBackup, parseBackup } from '../src/lib/db/backup'
import { AppDb } from '../src/lib/db/db'
import { seedRows } from '../src/lib/db/seed'
import type { Exercise, SetLog } from '../src/lib/db/schema'
import { updateSettings } from '../src/lib/db/settings'
import { createPlan, finishShopping, loadPlan, savePrice, setCooked, swapDinner, swapOptions } from '../src/lib/food'
import { addOwnItem, addRecipeToList, removeFromPantry, removeItem } from '../src/lib/goods'
import { levelOf, LEVELS, MEALS } from '../src/lib/meals'
import { exerciseProgress, stalledFor } from '../src/lib/progress'
import { importWorkout, parseWorkout, workoutText } from '../src/lib/shareWorkout'
import { addPurchase, summarize } from '../src/lib/spending'
import { startExercise } from '../src/lib/training'

const MON = '2027-01-04'
let db: AppDb
beforeEach(() => void (db = new AppDb('extras-test')))
afterEach(async () => {
  // Whatever a test did, its data must survive a backup.
  parseBackup(JSON.stringify(await createBackup(db)))
  await db.delete()
})

const priceAll = async () => {
  let cents = 100
  for (const p of await db.packages.toArray()) await savePrice(db, p.id, (cents += 7), MON)
}
const unpaid = async () => (await db.shopping.toArray()).filter((i) => i.source === 'plan')
  .reduce((sum, i) => sum + (i.priceCents ?? 0) * i.count, 0)

describe('swapping a dinner', () => {
  it('replaces one dinner, keeps the others and renews the list', async () => {
    await priceAll()
    await createPlan(db, MON)
    const before = (await loadPlan(db, MON))!
    const options = await swapOptions(db, MON, '2027-01-05', MON)
    expect(options.length).toBeGreaterThan(5)
    expect(options.map((o) => o.cents)).toEqual(options.map((o) => o.cents).sort((a, b) => a - b))
    const option = options.at(-1)!
    await swapDinner(db, MON, '2027-01-05', option.recipeId, MON)
    const after = (await loadPlan(db, MON))!
    expect(after.dinners.map((d) => d.recipeId)).toEqual(before.dinners.map((d, i) => (i === 1 ? option.recipeId : d.recipeId)))
    expect(after.totalCents).toBe(before.totalCents + option.cents)
    expect(await unpaid()).toBe(after.totalCents)
  })

  it('keeps what was paid in the total and buys only what is missing', async () => {
    await priceAll()
    await createPlan(db, MON)
    const paid = await unpaid()
    await db.shopping.toCollection().modify({ checked: true })
    const option = (await swapOptions(db, MON, MON, MON)).at(-1)!
    await swapDinner(db, MON, MON, option.recipeId, MON)
    expect((await loadPlan(db, MON))!.totalCents).toBe(paid + (await unpaid()))
    expect((await db.purchases.toArray()).map((p) => p.cents)).toEqual([paid])
    // Everything is at home after the second trip, so all four can be cooked in full.
    await db.shopping.toCollection().modify({ checked: true })
    await finishShopping(db, MON)
    for (const d of (await loadPlan(db, MON))!.dinners) {
      await setCooked(db, MON, d.date, true)
      const recipe = (await db.recipes.get(d.recipeId))!
      const used = (await loadPlan(db, MON))!.dinners.find((x) => x.date === d.date)!.used!
      expect(used.length).toBe(recipe.ingredients.filter((a) => a.ingredientId !== 'maitseained').length)
      for (const u of used) expect(u.amount).toBe(recipe.ingredients.find((a) => a.ingredientId === u.ingredientId)!.amount)
    }
    await expect(swapDinner(db, MON, MON, 'bolognese', MON)).rejects.toThrow('ei saa enam')
  })
})

it('never plans or offers a dinner with an avoided ingredient, a breakfast or a snack', async () => {
  await priceAll()
  await updateSettings(db, { avoidIngredients: ['juust', 'munad'], minDinnerKcal: 1 })
  const result = await createPlan(db, MON)
  const chosen = [...result.plan!.recipeIds, ...(await swapOptions(db, MON, MON, MON)).map((o) => o.recipeId)]
  for (const r of await db.recipes.bulkGet(chosen)) {
    expect(r!.meal).toBe('dinner')
    expect(r!.ingredients.some((a) => ['juust', 'munad'].includes(a.ingredientId))).toBe(false)
  }
  expect(result.avoided).toContain('kanapasta')
})

describe('own shopping items', () => {
  const rows = async () => (await db.shopping.toArray()).map((i) => [i.name, i.ingredientId, i.size])
  it('reads known goods in packages or amounts', async () => {
    for (const text of ['Riis 2', 'riis 400 g', 'Munad 6', 'Piim 2 l']) await addOwnItem(db, text, '', true)
    expect((await rows()).sort()).toEqual([['Munad', 'munad', 6], ['Piim', 'piim', 2000], ['Riis', 'riis', 2000], ['Riis', 'riis', 400]].sort())
    await expect(addOwnItem(db, 'Munad 200 g', '', true)).rejects.toThrow('ühikus tk')
  })
  it('stocks food, but not other goods', async () => {
    await addOwnItem(db, 'Šokolaad', '1,20', true)
    await addOwnItem(db, 'Hambapasta', '2', false)
    await db.shopping.toCollection().modify({ checked: true })
    await finishShopping(db, MON)
    const names = (await db.ingredients.bulkGet((await db.pantry.toArray()).map((p) => p.ingredientId))).map((i) => i!.name)
    expect(names.sort()).toEqual(['Toiduõli', 'Šokolaad'].sort())
    expect(await db.purchases.toArray()).toMatchObject([{ date: MON, cents: 320, unpriced: 0 }])
  })
  it('forgets goods only when nothing uses them, and leaves nothing behind on an error', async () => {
    await expect(addOwnItem(db, 'Šokolaad', 'x', true)).rejects.toThrow()
    expect(await db.ingredients.filter((i) => i.name === 'Šokolaad').count()).toBe(0)
    await addOwnItem(db, 'Šokolaad', '', true)
    const item = (await db.shopping.toArray())[0]!
    await removeFromPantry(db, item.ingredientId!)
    expect(await db.ingredients.get(item.ingredientId!)).toBeDefined()
    await removeItem(db, item.id)
    expect(await db.ingredients.get(item.ingredientId!)).toBeUndefined()
  })
  it('lists only what a recipe still lacks', async () => {
    await db.pantry.put({ ingredientId: 'munad', amount: 1, updated: MON })
    expect(await addRecipeToList(db, 'munapuder')).toEqual(['Munad', 'Rukkileib'])
    expect(await addRecipeToList(db, 'munapuder')).toEqual([])
    expect((await db.shopping.toArray()).every((i) => i.priceCents === null)).toBe(true)
  })
})

it('sums purchases by week and month, across a new year', async () => {
  const p = (date: string, cents: number) => ({ id: date, date, cents, unpriced: 0 })
  const list = [p('2027-01-04', 100), p('2027-01-03', 20), p('2026-12-31', 3), p('2026-11-30', 1000), p('2027-01-09', 5000)]
  expect(summarize(list, '2027-01-05')).toEqual({ week: 100, month: 120, lastMonth: 3 })
  await addPurchase(db, MON, '12,5', MON)
  expect(await db.purchases.toArray()).toMatchObject([{ cents: 1250 }])
  for (const [date, sum] of [[MON, ''], [MON, '0'], ['2027-01-05', '1'], ['', '1']] as const)
    await expect(addPurchase(db, date, sum, MON)).rejects.toThrow()
})

describe('shared workouts', () => {
  const exercise = (name: string, sets: number) => ({ name, sets }) as Exercise
  it('survives the trip without results', () => {
    const text = workoutText('Rind', [exercise('Surumine, kaldpink', 3), exercise('Dips', 1)], 'https://x.example/')
    expect(text).not.toMatch(/kg|kordus/)
    expect(parseWorkout(`Tere!\r\n${text.replaceAll('\n', '\r\n')}`)).toEqual({
      name: 'Rind', exercises: [{ name: 'Surumine, kaldpink', sets: 3 }, { name: 'Dips', sets: 1 }],
    })
    for (const bad of ['', 'Rind', 'Päeviku trenn: Rind', 'Päeviku trenn:\nDips, 2 seeriat', 'Päeviku trenn: A\nDips, 99 seeriat'])
      expect(parseWorkout(bad)).toBeNull()
  })
  it('keeps own exercises and workouts', async () => {
    const id = await startExercise(db, { name: 'Dips', sets: 4, reps: 5, weightKg: 10 })
    const own = await db.exercises.get(id)
    const text = workoutText('Rind', [exercise('dips', 2), exercise('Surumine', 3)], '')
    expect([await importWorkout(db, text), await importWorkout(db, text)]).toEqual(['Rind', 'Rind 2'])
    expect(await db.exercises.get(id)).toEqual(own)
    expect(await db.exercises.count()).toBe(2)
    expect((await db.trainingDays.toArray())[0]!.exerciseIds[0]).toBe(id)
    await expect(importWorkout(db, 'tere')).rejects.toThrow('ei leidnud')
  })
})

it('notices a best result that has stood for a month', () => {
  const log = (date: string, weightKg: number): SetLog =>
    ({ id: date, exerciseId: 'a', date, setIndex: 0, weightKg, reps: 8, at: '' })
  const dates = ['2026-11-20', '2026-11-27', '2026-12-04', '2026-12-11', '2026-12-18']
  const stalled = (logs: SetLog[], today = '2026-12-28') => stalledFor(exerciseProgress(logs, 'a', today)!, today)
  expect(stalled(dates.map((d) => log(d, 60)))).toBe(4)
  expect(stalled(dates.map((d, i) => log(d, 60 + i)))).toBe(0)
  expect(stalled(dates.slice(0, 4).map((d) => log(d, 60)))).toBe(0)
  expect(stalled(dates.map((d) => log(d, 60)), '2027-01-28')).toBe(0)
})

describe('meals', () => {
  it('has recipes in every group, and none names a missing ingredient', async () => {
    const recipes = await db.recipes.toArray()
    for (const m of MEALS) for (const l of LEVELS)
      expect(recipes.some((r) => r.meal === m.value && levelOf(r.kcal) === l.value), `${m.value} ${l.value}`).toBe(true)
    const known = new Set(await db.ingredients.toCollection().primaryKeys())
    expect(recipes.flatMap((r) => r.ingredients).every((a) => known.has(a.ingredientId))).toBe(true)
    expect([499, 500, 899, 900].map(levelOf)).toEqual(['low', 'medium', 'medium', 'high'])
  })

  const isNew = new Set(['seafilee', 'viinerid', 'sink', 'raim', 'seened', 'paprika', 'kurk', 'mais', 'nuudlid', 'kuskuss', 'manna', 'kodujuust', 'keefir', 'voi', 'moos', 'kakao', 'kaerahelbed', 'rukkileib', 'kohupiim', 'jogurt', 'banaan', 'oun', 'pahklivoi'])
  const oldFood = () => {
    const s = seedRows() as Record<string, any[]>
    return {
      ingredients: [...s.ingredients!.filter((i) => !isNew.has(i.id)), { id: 'mine', name: 'õun', unit: 'tk', always: false, fresh: false }],
      packages: s.packages!.filter((p) => !isNew.has(p.ingredientId)).map((p) => (p.id === 'rimi-riis' ? { ...p, priceCents: 150, priceDate: MON } : p)),
      // One dinner was edited by the user.
      recipes: s.recipes!.slice(0, 12).map(({ meal: _, ...r }, i) => (i ? r : { ...r, name: 'Minu pasta' })),
      pantry: s.pantry!,
    }
  }
  const expectUpgraded = async () => {
    expect(await db.recipes.count()).toBe(91)
    expect(await db.recipes.get('kanapasta')).toMatchObject({ name: 'Minu pasta', meal: 'dinner' })
    expect((await db.packages.get('rimi-riis'))!.priceCents).toBe(150)
    expect((await db.recipes.get('jogurt-oun'))!.ingredients.map((a) => a.ingredientId)).toEqual(['jogurt', 'mine'])
    expect((await db.ingredients.toArray()).filter((i) => i.name.toLowerCase() === 'õun')).toHaveLength(1)
  }

  it('upgrades a version 4 database', async () => {
    const before = new Dexie('extras-test')
    before.version(4).stores({
      settings: 'id', exercises: 'id, day', setLogs: 'id, date, [exerciseId+date]', badminton: 'id, date', todos: 'id',
      dayLogs: 'date', ingredients: 'id', recipes: 'id', packages: 'id, ingredientId', pantry: 'ingredientId',
      plans: 'weekStart', shopping: 'id', trainingDays: 'id', weights: 'date', images: 'id',
    })
    for (const [name, rows] of Object.entries(oldFood())) await before.table(name).bulkAdd(rows)
    before.close()
    await expectUpgraded()
  })

  it('imports a version 4 backup', async () => {
    const backup = await createBackup(db)
    const { purchases: _, ...tables } = backup.tables
    const old = parseBackup(JSON.stringify({ ...backup, schemaVersion: 4, tables: { ...tables, ...oldFood() } }))
    const { restoreBackup } = await import('../src/lib/db/backup')
    await restoreBackup(db, old)
    await expectUpgraded()
  })
})
