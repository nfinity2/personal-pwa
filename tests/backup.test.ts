import 'fake-indexeddb/auto'
import Dexie from 'dexie'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { countRows, createBackup, parseBackup, restoreBackup } from '../src/lib/db/backup'
import { AppDb } from '../src/lib/db/db'
import { DEFAULT_SETTINGS, SCHEMA_VERSION, TABLES } from '../src/lib/db/schema'
import { getSettings, updateSettings } from '../src/lib/db/settings'

let db: AppDb
beforeEach(() => void (db = new AppDb('test')))
afterEach(() => db.delete())

const codeOf = (text: string) => {
  try {
    parseBackup(text)
  } catch (err) {
    return (err as { code?: string }).code
  }
  return 'accepted'
}
const emptyTables = Object.fromEntries(Object.keys(TABLES).map((name) => [name, []]))
const file = (over: object = {}) =>
  JSON.stringify({
    app: 'personal-pwa',
    schemaVersion: SCHEMA_VERSION,
    exportedAt: '2026-12-28T10:00:00.000Z',
    tables: { ...emptyTables, settings: [DEFAULT_SETTINGS] },
    ...over,
  })

describe('settings', () => {
  it('returns defaults before anything is saved', async () => {
    expect(await getSettings(db)).toEqual(DEFAULT_SETTINGS)
  })

  it('keeps other fields when concurrent patches are saved', async () => {
    await Promise.all([updateSettings(db, { kcalTarget: 3000 }), updateSettings(db, { store: 'coop' })])
    expect(await getSettings(db)).toEqual({ ...DEFAULT_SETTINGS, kcalTarget: 3000, store: 'coop' })
  })
})

describe('backup', () => {
  it('covers every table in the database', async () => {
    await db.open()
    expect(db.tables.map((t) => t.name).sort()).toEqual(Object.keys(TABLES).sort())
  })

  it('round-trips through JSON and replaces later changes', async () => {
    await updateSettings(db, { kcalTarget: 2950, budgetCents: 2550 })
    const text = JSON.stringify(await createBackup(db))
    await updateSettings(db, { kcalTarget: 1, store: 'coop' })

    const backup = parseBackup(text)
    expect(countRows(backup)).toBeGreaterThan(50)
    await restoreBackup(db, backup)
    expect(await getSettings(db)).toEqual({ ...DEFAULT_SETTINGS, kcalTarget: 2950, budgetCents: 2550 })
  })

  it('changes nothing when a restore fails halfway', async () => {
    await updateSettings(db, { kcalTarget: 2950 })
    const backup = parseBackup(file())
    // Duplicate key: the second add fails after the table was cleared.
    backup.tables.settings!.push({ ...DEFAULT_SETTINGS })
    await expect(restoreBackup(db, backup)).rejects.toThrow()
    expect((await getSettings(db)).kcalTarget).toBe(2950)
  })

  it('imports a version 1 backup and leaves newer tables alone', async () => {
    const old = file({ schemaVersion: 1, tables: { settings: [{ ...DEFAULT_SETTINGS, kcalTarget: 2800 }] } })
    await restoreBackup(db, parseBackup(old))
    expect((await getSettings(db)).kcalTarget).toBe(2800)
    expect(await db.recipes.count()).toBe(12)
  })

  const exercise = (id: string, name: string) => ({
    id, day: 'chest', order: 0, name, sets: 2, repMin: 6, repMax: 10, restSec: 120, incrementKg: 2.5, archived: false,
  })
  const old = [
    exercise('chest-0', 'Lamades surumine kangiga'), exercise('chest-1', 'Kaldpingil surumine hantlitega'),
    exercise('chest-2', 'Minu nimi'), { ...exercise('own-id', 'Kelk'), day: 'mine' },
  ]
  const oldDays = [
    { id: 'chest', name: 'Rind', order: 0, archived: false }, { id: 'mine', name: 'Kelgupäev', order: 1, archived: false },
  ]
  const newDays = [{ id: 'mine', name: 'Kelgupäev', exerciseIds: ['own-id'] }]
  const oldSet = { id: 's', exerciseId: 'chest-0', date: '2026-12-20', setIndex: 0, weightKg: 60, reps: 8, at: '2026-12-20T10:00:00.000Z' }
  const kept = ['chest-0', 'chest-2', 'own-id']

  it('imports a version 3 backup without unused ready-made exercises', async () => {
    const text = file({ schemaVersion: 3, tables: { ...emptyTables, settings: [DEFAULT_SETTINGS], exercises: old, setLogs: [oldSet], trainingDays: oldDays } })
    await restoreBackup(db, parseBackup(text))
    expect(await db.exercises.toCollection().primaryKeys()).toEqual(kept)
    expect(await db.setLogs.count()).toBe(1)
    expect(await db.trainingDays.toArray()).toEqual(newDays)
    expect(codeOf(file({ schemaVersion: 3, tables: { ...emptyTables, exercises: [null] } }))).toBe('damaged')
  })

  it('keeps current days when an older backup has none, and renamed ready-made days', async () => {
    const day = { id: 'd', name: 'Jalad', exerciseIds: ['x'] }
    await db.trainingDays.add(day)
    const { trainingDays: _, weights: _w, images: _i, ...v2 } = emptyTables
    await restoreBackup(db, parseBackup(file({ schemaVersion: 2, tables: { ...v2, settings: [DEFAULT_SETTINGS] } })))
    expect(await db.trainingDays.toArray()).toEqual([day])

    const days = [
      { id: 'chest', name: 'Minu rind', order: 0, archived: false }, { id: 'back', name: 'Selg', order: 1, archived: false },
      { id: 'lower', name: 'Alakeha', order: 2, archived: false },
    ]
    const exercises = [exercise('k', 'Kelk'), { ...exercise('lower-0', 'Kükk kangiga'), day: 'lower' }]
    const { tables } = parseBackup(file({ schemaVersion: 3, tables: { ...emptyTables, trainingDays: days, exercises } }))
    expect(tables.trainingDays).toEqual([{ id: 'chest', name: 'Minu rind', exerciseIds: ['k'] }])
    expect(tables.exercises!.map((e) => e.id)).toEqual(['k'])
  })

  it.each([2, 3])('upgrades a version %i database without losing sets', async (version) => {
    const before = new Dexie('test')
    before.version(version).stores({
      settings: 'id', exercises: 'id, day', setLogs: 'id, date, [exerciseId+date]', todos: 'id',
      ...(version === 3 && { trainingDays: 'id', weights: 'date', images: 'id' }),
    })
    await before.table('exercises').bulkAdd(old)
    await before.table('setLogs').put(oldSet)
    await before.table('todos').put({ id: 't', text: 'x', due: null, createdAt: '2026-12-20T10:00:00.000Z', doneAt: null })
    if (version === 3) await before.table('trainingDays').bulkAdd(oldDays)
    before.close()
    expect(await db.exercises.toCollection().primaryKeys()).toEqual(kept)
    expect([await db.setLogs.count(), await db.todos.count()]).toEqual([1, 1])
    expect(await db.trainingDays.toArray()).toEqual(version === 3 ? newDays : [])
  })

  it('upgrades a version 1 database with seeds and keeps settings', async () => {
    const v1 = new Dexie('test')
    v1.version(1).stores({ settings: 'id' })
    await v1.table('settings').put({ ...DEFAULT_SETTINGS, kcalTarget: 2700 })
    v1.close()
    expect((await getSettings(db)).kcalTarget).toBe(2700)
    expect(await db.exercises.count()).toBe(0)
    expect(await db.recipes.count()).toBe(12)
  })

  it('seeds valid rows without any price', async () => {
    const backup = await createBackup(db)
    expect(codeOf(JSON.stringify(backup))).toBe('accepted')
    expect(await db.packages.filter((p) => p.priceCents !== null).count()).toBe(0)
  })

  it('accepts a settings row that lacks a newer field', () => {
    expect(codeOf(file({ tables: { ...emptyTables, settings: [{ id: 'app', kcalTarget: 3000 }] } }))).toBe('accepted')
  })

  it.each([
    ['not-json', 'hello'],
    ['not-ours', '[]'],
    ['not-ours', '{"app":"other"}'],
    ['too-new', file({ schemaVersion: SCHEMA_VERSION + 1 })],
    ['damaged', file({ schemaVersion: 'x' })],
    ['damaged', file({ exportedAt: 'yesterday' })],
    ['damaged', file({ tables: {} })],
    ['damaged', file({ tables: { ...emptyTables, settings: [{ ...DEFAULT_SETTINGS, kcalTarget: '3100' }] } })],
  ])('rejects a bad file as %s', (code, text) => {
    expect(codeOf(text)).toBe(code)
  })
})
