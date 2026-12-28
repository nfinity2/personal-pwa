import { addDays, formatShortDate, formatWeekday } from './dates'
import type { AppDb } from './db/db'
import type { PlannedDinner, Recipe, Todo } from './db/schema'
import { mondayOf } from './food'

/** Open to-dos by due date, undated ones last; done ones newest first. */
export function splitTodos(todos: Todo[]): { open: Todo[]; done: Todo[] } {
  const key = (t: Todo) => `${t.due ?? '9999-12-31'} ${t.createdAt}`
  return {
    open: todos.filter((t) => !t.doneAt).sort((a, b) => (key(a) < key(b) ? -1 : 1)),
    done: todos.filter((t) => t.doneAt).sort((a, b) => (a.doneAt! > b.doneAt! ? -1 : 1)),
  }
}

export function dueLabel(due: string, today: string): string {
  if (due === today) return 'täna'
  if (due === addDays(today, 1)) return 'homme'
  if (due > today && due < addDays(today, 7)) return formatWeekday(due)
  return formatShortDate(due)
}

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
