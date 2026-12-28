import Dexie, { type EntityTable, type Transaction } from 'dexie'
import {
  SCHEMA_VERSION,
  type BadmintonLog, type DayLog, type Exercise, type Ingredient, type Package,
  type PantryItem, type Recipe, type SetLog, type Settings, type ShoppingItem,
  type StoredImage, type Todo, type TrainingDay, type WeekPlan, type WeightLog,
} from './schema'
import { defaultDays } from './programs'
import { seedRows } from './seed'

export class AppDb extends Dexie {
  settings!: EntityTable<Settings, 'id'>
  exercises!: EntityTable<Exercise, 'id'>
  setLogs!: EntityTable<SetLog, 'id'>
  badminton!: EntityTable<BadmintonLog, 'id'>
  todos!: EntityTable<Todo, 'id'>
  dayLogs!: EntityTable<DayLog, 'date'>
  ingredients!: EntityTable<Ingredient, 'id'>
  recipes!: EntityTable<Recipe, 'id'>
  packages!: EntityTable<Package, 'id'>
  pantry!: EntityTable<PantryItem, 'ingredientId'>
  plans!: EntityTable<WeekPlan, 'weekStart'>
  shopping!: EntityTable<ShoppingItem, 'id'>
  trainingDays!: EntityTable<TrainingDay, 'id'>
  weights!: EntityTable<WeightLog, 'date'>
  images!: EntityTable<StoredImage, 'id'>

  constructor(name = 'paevik') {
    super(name)
    // Never edit a shipped version: add the next one below it.
    this.version(1).stores({ settings: 'id' })
    this.version(2)
      .stores({
        exercises: 'id, day',
        setLogs: 'id, date, [exerciseId+date]',
        badminton: 'id, date',
        todos: 'id',
        dayLogs: 'date',
        ingredients: 'id',
        recipes: 'id',
        packages: 'id, ingredientId',
        pantry: 'ingredientId',
        plans: 'weekStart',
        shopping: 'id',
      })
      .upgrade((tx) => add(tx, seedRows()))
    this.version(3)
      .stores({ trainingDays: 'id', weights: 'date', images: 'id' })
      .upgrade((tx) => add(tx, { trainingDays: defaultDays() }))
    // A new database skips upgrades and only fires populate.
    this.on('populate', (tx) => add(tx, { ...seedRows(), trainingDays: defaultDays() }))
    if (this.verno !== SCHEMA_VERSION) throw new Error('SCHEMA_VERSION is out of date')
  }
}

async function add(tx: Transaction, tables: Record<string, object[]>): Promise<void> {
  for (const [table, rows] of Object.entries(tables)) await tx.table(table).bulkAdd(rows)
}

export const db = new AppDb()
