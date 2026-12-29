import { DEFAULT_ACCENT, DEFAULT_BACKGROUND, isHexColor } from '../theme'
import { parseHttpsUrl } from '../url'

export type Store = 'rimi' | 'coop'
export type Goal = 'gain' | 'keep' | 'lose'

export interface Settings {
  id: 'app'
  kcalTarget: number
  /** Weekly dinner budget in cents; null until the user sets it. */
  budgetCents: number | null
  store: Store
  dinners: number
  minDinnerKcal: number
  coffeeMilk: boolean
  /** Coffee milk per week in ml. */
  coffeeMilkMl: number
  /** Public timetable page of the user's group; opened, never fetched. */
  timetableUrl: string | null
  name: string
  birthYear: number | null
  heightCm: number | null
  goal: Goal | null
  /** Allergies and disliked food, as free text. */
  avoid: string
  /** Ingredients whose recipes stay out of the menu. */
  avoidIngredients: string[]
  /** Colours as #rrggbb, as picked; theme.ts keeps the text readable. */
  accent: string
  background: string
  /** How strongly the background colour covers the photo, in percent. */
  photoDim: number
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
  coffeeMilkMl: 1000,
  timetableUrl: null,
  name: '',
  birthYear: null,
  heightCm: null,
  goal: null,
  avoid: '',
  avoidIngredients: [],
  accent: DEFAULT_ACCENT,
  background: DEFAULT_BACKGROUND,
  photoDim: 65,
  lastBackupAt: null,
}

// ---- Training ----

/** A workout the user put together and named. */
export interface TrainingDay {
  id: string
  name: string
  exerciseIds: string[]
}

export interface Exercise {
  id: string
  /** Unused since version 4, when a day began to list its exercises. */
  day: string
  order: number
  name: string
  sets: number
  repMin: number
  /** Every set at or above this many reps triggers a "more weight" hint. */
  repMax: number
  restSec: number
  /** 0 for bodyweight exercises. */
  incrementKg: number
  /** Hidden instead of deleted, so that logged sets keep their exercise. */
  archived: boolean
}

export interface SetLog {
  id: string
  exerciseId: string
  /** Local date; an exercise has at most one session per date. */
  date: string
  /** 0-based position within the session. */
  setIndex: number
  weightKg: number
  reps: number
  at: string
}

export interface BadmintonLog {
  id: string
  date: string
  minutes: number
}

// ---- Today ----

/** No longer shown; kept so that old entries stay in backups. */
export interface Todo {
  id: string
  text: string
  due: string | null
  createdAt: string
  doneAt: string | null
}

export interface DayLog {
  date: string
  kcal: number
}

// ---- Profile ----

export interface WeightLog {
  date: string
  kg: number
}

export interface StoredImage {
  id: 'background'
  /** JPEG data URL, so that it fits in the JSON backup. */
  data: string
}

// ---- Food ----

export type Unit = 'g' | 'ml' | 'tk'

export interface Ingredient {
  id: string
  name: string
  unit: Unit
  /** Spices and the like: always at home, never priced, bought or deducted. */
  always: boolean
  /** Spoils within days, so old pantry stock needs a check. */
  fresh: boolean
}

export interface Amount {
  ingredientId: string
  amount: number
}

export type Meal = 'breakfast' | 'dinner' | 'snack'

export interface Recipe {
  id: string
  name: string
  /** Only dinners go into the menu. */
  meal: Meal
  /** Per meal: every recipe makes one portion. */
  kcal: number
  protein: number
  /** True until the user has entered their own nutrition values. */
  estimated: boolean
  minutes: number
  steps: string
  ingredients: Amount[]
  archived: boolean
}

export interface Package {
  id: string
  ingredientId: string
  store: Store
  size: number
  /** Null until the user enters it. Never seed a price. */
  priceCents: number | null
  /** Local date on which the price was entered. */
  priceDate: string | null
}

export interface PantryItem extends Amount {
  /** Local date of the last addition or correction. */
  updated: string
}

export interface PlannedDinner {
  date: string
  recipeId: string
  /** What cooking took from the pantry; null while not cooked. */
  used: Amount[] | null
}

export interface WeekPlan {
  /** Monday of the week. */
  weekStart: string
  createdAt: string
  store: Store
  budgetCents: number | null
  /** Price of the shopping this plan needed. */
  totalCents: number
  coffeeMilkMl: number
  /** Coffee milk of a finished week has been taken out of the pantry. */
  coffeeMilkSettled: boolean
  dinners: PlannedDinner[]
}

export interface ShoppingItem {
  id: string
  name: string
  /** Set for pantry goods; null for free-text items. */
  ingredientId: string | null
  size: number | null
  count: number
  /** Price of one package. */
  priceCents: number | null
  priceDate: string | null
  checked: boolean
  source: 'plan' | 'manual'
  order: number
}

/** Something added to a day's kcal by tapping, so that it can be taken back. */
export interface Eaten {
  id: string
  date: string
  /** Empty for a typed number. */
  name: string
  kcal: number
  protein: number
  /** What it took from the pantry. A planned dinner keeps that in the plan. */
  used: Amount[]
  at: string
}

/** One visit to a shop. */
export interface Purchase {
  id: string
  date: string
  cents: number
  /** Goods without a price, which the sum leaves out. */
  unpriced: number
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
    isPositiveInt(s.coffeeMilkMl) &&
    (s.timetableUrl === null || parseHttpsUrl(s.timetableUrl) !== null) &&
    typeof s.name === 'string' &&
    (s.birthYear === null || isPositiveInt(s.birthYear)) &&
    (s.heightCm === null || isPositiveInt(s.heightCm)) &&
    [null, 'gain', 'keep', 'lose'].includes(s.goal as string | null) &&
    typeof s.avoid === 'string' &&
    Array.isArray(s.avoidIngredients) && s.avoidIngredients.every((v) => typeof v === 'string') &&
    isHexColor(s.accent) && isHexColor(s.background) &&
    isPositiveInt(s.photoDim) && (s.photoDim as number) <= 100 &&
    isIsoOrNull(s.lastBackupAt)
  )
}

type Check = (v: unknown) => boolean
const str: Check = (v) => typeof v === 'string'
const id: Check = (v) => typeof v === 'string' && v !== ''
const bool: Check = (v) => typeof v === 'boolean'
const int: Check = (v) => Number.isInteger(v) && (v as number) >= 0
const pos: Check = isPositiveInt
const num: Check = (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0
const date: Check = (v) => typeof v === 'string' && /^\d{4}-\d\d-\d\d$/.test(v)
const iso: Check = (v) => v !== null && isIsoOrNull(v)
const oneOf = (...options: readonly unknown[]): Check => (v) => options.includes(v)
const nullable = (check: Check): Check => (v) => v === null || check(v)
const list = (check: Check): Check => (v) => Array.isArray(v) && v.every(check)
const shape = (fields: Record<string, Check>): Check => (v) =>
  typeof v === 'object' && v !== null &&
  Object.entries(fields).every(([key, check]) => check((v as Row)[key]))

const store = oneOf('rimi', 'coop')
const amount = shape({ ingredientId: id, amount: num })

export interface TableInfo {
  /** Schema version that introduced the table. */
  since: number
  isValid: (row: Row) => boolean
}

/** Every table in the database. Backups are driven by this list. */
export const TABLES: Record<string, TableInfo> = {
  settings: { since: 1, isValid: isSettings },
  exercises: {
    since: 2,
    isValid: shape({
      id, day: id, order: num, name: str, sets: pos, repMin: pos,
      repMax: pos, restSec: int, incrementKg: num, archived: bool,
    }),
  },
  setLogs: {
    since: 2,
    isValid: shape({ id, exerciseId: id, date, setIndex: int, weightKg: num, reps: int, at: iso }),
  },
  badminton: { since: 2, isValid: shape({ id, date, minutes: pos }) },
  todos: {
    since: 2,
    isValid: shape({ id, text: str, due: nullable(date), createdAt: iso, doneAt: nullable(iso) }),
  },
  dayLogs: { since: 2, isValid: shape({ date, kcal: int }) },
  ingredients: {
    since: 2,
    isValid: shape({ id, name: str, unit: oneOf('g', 'ml', 'tk'), always: bool, fresh: bool }),
  },
  recipes: {
    since: 2,
    isValid: shape({
      id, name: str, meal: oneOf('breakfast', 'dinner', 'snack'), kcal: int, protein: int, estimated: bool, minutes: int, steps: str,
      ingredients: list(amount), archived: bool,
    }),
  },
  packages: {
    since: 2,
    isValid: shape({
      id, ingredientId: id, store, size: pos, priceCents: nullable(pos), priceDate: nullable(date),
    }),
  },
  pantry: { since: 2, isValid: shape({ ingredientId: id, amount: num, updated: date }) },
  plans: {
    since: 2,
    isValid: shape({
      weekStart: date, createdAt: iso, store, budgetCents: nullable(int), totalCents: int,
      coffeeMilkMl: int, coffeeMilkSettled: bool,
      dinners: list(shape({ date, recipeId: id, used: nullable(list(amount)) })),
    }),
  },
  shopping: {
    since: 2,
    isValid: shape({
      id, name: str, ingredientId: nullable(id), size: nullable(pos), count: pos,
      priceCents: nullable(int), priceDate: nullable(date), checked: bool,
      source: oneOf('plan', 'manual'), order: num,
    }),
  },
  trainingDays: { since: 3, isValid: shape({ id, name: str, exerciseIds: list(id) }) },
  purchases: { since: 5, isValid: shape({ id, date, cents: int, unpriced: int }) },
  eaten: { since: 6, isValid: shape({ id, date, name: str, kcal: int, protein: int, used: list(amount), at: iso }) },
  weights: { since: 3, isValid: shape({ date, kg: num }) },
  images: {
    since: 3,
    isValid: shape({ id: oneOf('background'), data: (v) => typeof v === 'string' && v.startsWith('data:image/jpeg;base64,') }),
  },
}

export const SCHEMA_VERSION = 6
