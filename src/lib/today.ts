import type { AppDb } from './db/db'
import type { PlannedDinner, Recipe } from './db/schema'
import { mondayOf } from './food'

export interface TodayDinner {
  weekStart: string
  dinner: PlannedDinner
  recipe: Recipe | undefined
}

export async function loadDinner(db: AppDb, today: string): Promise<TodayDinner | null> {
  const plan = await db.plans.get(mondayOf(today))
  const dinner = plan?.dinners.find((d) => d.date === today)
  if (!plan || !dinner) return null
  return { weekStart: plan.weekStart, dinner, recipe: await db.recipes.get(dinner.recipeId) }
}

export async function saveKcal(db: AppDb, date: string, kcal: number | null): Promise<void> {
  if (kcal === null) await db.dayLogs.delete(date)
  else await db.dayLogs.put({ date, kcal })
}
