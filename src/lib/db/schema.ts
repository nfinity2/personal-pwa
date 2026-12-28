export type Store = 'rimi' | 'coop'

export interface Settings {
  id: 'app'
  kcalTarget: number
  /** Weekly dinner budget in cents; null until the user sets it. */
  budgetCents: number | null
  store: Store
  dinners: number
  minDinnerKcal: number
  coffeeMilk: boolean
  /** ISO timestamp of the last successful export. */
  lastBackupAt: string | null
}

export const DEFAULT_SETTINGS: Settings = {
  id: 'app',
  kcalTarget: 3100,
  budgetCents: null,
  store: 'rimi',
  dinners: 4,
  minDinnerKcal: 900,
  coffeeMilk: true,
  lastBackupAt: null,
}

export type Row = Record<string, unknown>

const isPositiveInt = (v: unknown) => Number.isInteger(v) && (v as number) > 0
const isIsoOrNull = (v: unknown) =>
  v === null || (typeof v === 'string' && !Number.isNaN(Date.parse(v)))

function isSettings(row: Row): boolean {
  // Merge defaults first: fields added later are legitimately absent.
  const s: Row = { ...DEFAULT_SETTINGS, ...row }
  return (
    row.id === 'app' &&
    isPositiveInt(s.kcalTarget) &&
    (s.budgetCents === null || (Number.isInteger(s.budgetCents) && (s.budgetCents as number) >= 0)) &&
    (s.store === 'rimi' || s.store === 'coop') &&
    isPositiveInt(s.dinners) &&
    isPositiveInt(s.minDinnerKcal) &&
    typeof s.coffeeMilk === 'boolean' &&
    isIsoOrNull(s.lastBackupAt)
  )
}

export interface TableInfo {
  /** Schema version that introduced the table. */
  since: number
  isValid: (row: Row) => boolean
}

/** Every table in the database. Backups are driven by this list. */
export const TABLES: Record<string, TableInfo> = {
  settings: { since: 1, isValid: isSettings },
}

export const SCHEMA_VERSION = 1
