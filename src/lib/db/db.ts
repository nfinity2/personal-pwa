import Dexie, { type EntityTable, type Transaction } from 'dexie'
import {
  SCHEMA_VERSION,
  type BadmintonLog, type DayLog, type Eaten, type Exercise, type Ingredient, type Package,
  type PantryItem, type Purchase, type Recipe, type SetLog, type Settings, type ShoppingItem,
  type StoredImage, type Todo, type TrainingDay, type WeekPlan, type WeightLog,
} from './schema'
import { convertDays, withoutUnusedSeeds } from './oldExercises'
import { addRecipes } from './meals'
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
  eaten!: EntityTable<Eaten, 'id'>
  purchases!: EntityTable<Purchase, 'id'>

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
    this.version(3).stores({ trainingDays: 'id', weights: 'date', images: 'id' })
    this.version(4).stores({}).upgrade(async (tx) => {
      const all = await tx.table('exercises').toArray()
      const kept = new Set(withoutUnusedSeeds(all, await tx.table('setLogs').toArray()))
      const days = convertDays(await tx.table('trainingDays').toArray(), [...kept])
      await tx.table('trainingDays').clear()
      await tx.table('trainingDays').bulkAdd(days)
      await tx.table('exercises').bulkDelete(all.filter((e) => !kept.has(e)).map((e) => e.id))
    })
    this.version(5).stores({ purchases: 'id, date' }).upgrade((tx) => newRecipes(tx, 5))
    this.version(6).stores({ eaten: 'id, date' }).upgrade((tx) => newRecipes(tx, 6))
    // A new database skips upgrades and only fires populate.
    this.on('populate', (tx) => add(tx, seedRows()))
    if (this.verno !== SCHEMA_VERSION) throw new Error('SCHEMA_VERSION is out of date')
  }
}

async function newRecipes(tx: Transaction, version: 5 | 6): Promise<void> {
  const [ingredients, packages, recipes] = await Promise.all(
    ['ingredients', 'packages', 'recipes'].map((name) => tx.table(name).toArray()),
  )
  const food = addRecipes({ ingredients: ingredients!, packages: packages!, recipes: recipes! }, version)
  for (const [name, rows] of Object.entries(food)) await tx.table(name).bulkPut(rows)
}

async function add(tx: Transaction, tables: Record<string, object[]>): Promise<void> {
  for (const [table, rows] of Object.entries(tables)) await tx.table(table).bulkAdd(rows)
}

export const db = new AppDb()
