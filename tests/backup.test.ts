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

  it('upgrades a version 1 database with seeds and keeps settings', async () => {
    const v1 = new Dexie('test')
    v1.version(1).stores({ settings: 'id' })
    await v1.table('settings').put({ ...DEFAULT_SETTINGS, kcalTarget: 2700 })
    v1.close()
    expect((await getSettings(db)).kcalTarget).toBe(2700)
    expect(await db.exercises.count()).toBe(20)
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
