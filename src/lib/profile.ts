import { addDays } from './dates'
import type { WeightLog } from './db/schema'

export interface WeightTrend {
  today: number | null
  last: WeightLog | null
  /** Change over about the last month; null until there are two entries. */
  change: number | null
  since: string | null
}

/** Mean of the last seven days, which hides daily swings. Null without entries. */
export function weekAverage(logs: readonly WeightLog[], today: string): number | null {
  const week = logs.filter((l) => l.date <= today && l.date > addDays(today, -7))
  return week.length ? Math.round((week.reduce((sum, l) => sum + l.kg, 0) / week.length) * 10) / 10 : null
}

const MONTH_DAYS = 31

export function weightTrend(logs: readonly WeightLog[], today: string): WeightTrend {
  const past = logs.filter((l) => l.date <= today).sort((a, b) => (a.date < b.date ? -1 : 1))
  const last = past.at(-1) ?? null
  const from = last && addDays(last.date, -MONTH_DAYS)
  const first = past.find((l) => l.date >= from!) ?? null
  const comparable = last && first && first.date !== last.date
  return {
    today: last?.date === today ? last.kg : null,
    last,
    change: comparable ? Math.round((last.kg - first.kg) * 10) / 10 : null,
    since: comparable ? first.date : null,
  }
}
