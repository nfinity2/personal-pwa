import type { AppDb } from './db'
import { addRecipes } from './meals'
import { convertDays, withoutUnusedSeeds } from './oldExercises'
import { SCHEMA_VERSION, TABLES, type Row } from './schema'

const APP_ID = 'personal-pwa'

export interface Backup {
  app: typeof APP_ID
  schemaVersion: number
  exportedAt: string
  tables: Record<string, Row[]>
}

export type BackupErrorCode = 'not-json' | 'not-ours' | 'too-new' | 'damaged'

export class BackupError extends Error {
  constructor(readonly code: BackupErrorCode, detail = '') {
    super(`${code} ${detail}`.trim())
  }
}

/** Entry n converts the tables of a version n backup to version n + 1. */
const BACKUP_MIGRATIONS: Record<number, (tables: Backup['tables']) => Backup['tables']> = {
  // Version 4 dropped the ready-made exercises and days.
  3: (tables) => {
    const { exercises, setLogs, trainingDays } = tables
    // A broken file goes on to validation as it is.
    if (![exercises, setLogs, trainingDays ?? []].every((t) => Array.isArray(t) && t.every(isRecord))) return tables
    const kept = withoutUnusedSeeds(exercises!, setLogs!)
    // Version 2 had no days: a missing table stays missing, so the current days are left alone.
    return { ...tables, exercises: kept, ...(trainingDays && { trainingDays: convertDays(trainingDays, kept) }) }
  },
  // Version 5 gave recipes a meal and added new ones.
  4: (tables) => withRecipes(tables, 5),
  // Version 6 added many more recipes.
  5: (tables) => withRecipes(tables, 6),
}

function withRecipes(tables: Backup['tables'], version: 5 | 6): Backup['tables'] {
  const { ingredients, packages, recipes } = tables
  // Version 1 had no food; a broken file goes on to validation as it is.
  if (![ingredients, packages, recipes].every((t) => Array.isArray(t) && t.every(isRecord))) return tables
  return { ...tables, ...addRecipes({ ingredients: ingredients!, packages: packages!, recipes: recipes! }, version) }
}

const isRecord = (v: unknown): v is Row =>
  typeof v === 'object' && v !== null && !Array.isArray(v)

export function createBackup(db: AppDb, now = new Date()): Promise<Backup> {
  // One read transaction, so that all tables are from the same moment.
  return db.transaction('r', db.tables, async () => {
    const tables: Backup['tables'] = {}
    for (const table of db.tables) tables[table.name] = await table.toArray()
    return { app: APP_ID, schemaVersion: SCHEMA_VERSION, exportedAt: now.toISOString(), tables }
  })
}

/** Parses and fully validates a backup file before anything is written. */
export function parseBackup(text: string): Backup {
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    throw new BackupError('not-json')
  }
  if (!isRecord(raw) || raw.app !== APP_ID) throw new BackupError('not-ours')

  const { schemaVersion, exportedAt } = raw
  if (typeof schemaVersion !== 'number' || !Number.isInteger(schemaVersion) || schemaVersion < 1)
    throw new BackupError('damaged', 'schemaVersion')
  if (schemaVersion > SCHEMA_VERSION) throw new BackupError('too-new')
  if (typeof exportedAt !== 'string' || Number.isNaN(Date.parse(exportedAt)))
    throw new BackupError('damaged', 'exportedAt')
  if (!isRecord(raw.tables)) throw new BackupError('damaged', 'tables')

  let source = raw.tables as Backup['tables']
  for (let v = schemaVersion; v < SCHEMA_VERSION; v++)
    source = BACKUP_MIGRATIONS[v]?.(source) ?? source

  const tables: Backup['tables'] = {}
  for (const [name, info] of Object.entries(TABLES)) {
    const rows: unknown = source[name]
    // An older backup cannot contain a newer table; import leaves that one alone.
    if (rows === undefined && info.since > schemaVersion) continue
    if (!Array.isArray(rows) || !rows.every((r) => isRecord(r) && info.isValid(r)))
      throw new BackupError('damaged', name)
    tables[name] = rows
  }
  return { app: APP_ID, schemaVersion: SCHEMA_VERSION, exportedAt, tables }
}

/** Replaces the contents of every table in the backup, or changes nothing. */
export function restoreBackup(db: AppDb, backup: Backup): Promise<void> {
  return db.transaction('rw', db.tables, async () => {
    for (const [name, rows] of Object.entries(backup.tables)) {
      await db.table(name).clear()
      await db.table(name).bulkAdd(rows)
    }
  })
}

export const countRows = (backup: Backup): number =>
  Object.values(backup.tables).reduce((sum, rows) => sum + rows.length, 0)
