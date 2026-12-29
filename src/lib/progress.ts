import { addDays, daysBetween } from './dates'
import type { SetLog, TrainingDay } from './db/schema'

export interface Point {
  date: string
  value: number
}

export interface Progress {
  /** Reps when the exercise was never done with a weight. */
  unit: 'kg' | 'krd'
  /** The best set of each session, oldest first. */
  points: Point[]
  best: SetLog
  /** Estimated one-rep maximum per session; empty without weights. */
  estimates: Point[]
}

/** Heavier is better, then more reps. */
const better = (a: SetLog, b: SetLog) => a.weightKg - b.weightKg || a.reps - b.reps

/** One-rep maximum by Epley's formula. Zero without a weight or with more than 12 reps, where it guesses too high. */
const estimate = ({ weightKg, reps }: SetLog): number =>
  reps > 12 ? 0 : reps === 1 ? weightKg : weightKg * (1 + reps / 30)

export function exerciseProgress(logs: readonly SetLog[], exerciseId: string, today: string): Progress | null {
  const own = logs.filter((l) => l.exerciseId === exerciseId && l.date <= today)
    .sort((a, b) => a.date.localeCompare(b.date) || a.setIndex - b.setIndex)
  if (!own.length) return null
  const unit = own.some((l) => l.weightKg > 0) ? 'kg' : 'krd'
  const top = new Map<string, SetLog>()
  let best = own[0]!
  for (const l of own) {
    const known = top.get(l.date)
    if (!known || better(l, known) > 0) top.set(l.date, l)
    // On a tie the first time counts.
    if (better(l, best) > 0) best = l
  }
  const points = [...top].map(([date, l]) => ({ date, value: unit === 'kg' ? l.weightKg : l.reps }))
  const max = new Map<string, number>()
  for (const l of own) if (estimate(l)) max.set(l.date, Math.max(max.get(l.date) ?? 0, estimate(l)))
  const estimates = [...max].map(([date, value]) => ({ date, value: Math.round(value * 2) / 2 }))
  return { unit, points, best, estimates }
}

/**
 * A record is more weight than ever, more reps with the heaviest weight, or a
 * higher estimated maximum. The first session has nothing to beat.
 */
export function isRecord(set: SetLog, logs: readonly SetLog[]): boolean {
  const before = logs.filter((l) => l.exerciseId === set.exerciseId && l.id !== set.id &&
    (l.date < set.date || (l.date === set.date && l.setIndex < set.setIndex)))
  if (!before.some((l) => l.date < set.date)) return false
  const top = Math.max(...before.map((l) => l.weightKg))
  if (set.weightKg > top) return true
  if (set.weightKg === top && before.every((l) => l.weightKg < top || l.reps < set.reps)) return true
  return estimate(set) > Math.max(...before.map(estimate))
}

export interface PastDay {
  date: string
  exerciseIds: string[]
  sets: number
}

/** Training days, latest first, with exercises in the order they were done. */
export function history(logs: readonly SetLog[]): PastDay[] {
  const days = new Map<string, PastDay>()
  for (const l of [...logs].sort((a, b) => b.date.localeCompare(a.date) || a.at.localeCompare(b.at) || a.setIndex - b.setIndex)) {
    const day = days.get(l.date) ?? { date: l.date, exerciseIds: [], sets: 0 }
    if (!day.exerciseIds.includes(l.exerciseId)) day.exerciseIds.push(l.exerciseId)
    day.sets++
    days.set(l.date, day)
  }
  return [...days.values()]
}

/** Workouts since the best result, when it has stood for a month of regular training; otherwise 0. */
export function stalledFor({ points, best }: Progress, today: string): number {
  const last = points.at(-1)!.date
  const since = points.filter((p) => p.date > best.date).length
  return since >= 4 && daysBetween(best.date, last) >= 28 && daysBetween(last, today) <= 21 ? since : 0
}

export interface Scale {
  min: number
  max: number
  ticks: number[]
}

/** Round axis values around the data. A flat line gets some room as well. */
export function niceScale(values: readonly number[]): Scale {
  const low = Math.min(...values)
  const high = Math.max(...values)
  const rough = Math.max(high - low, Math.abs(high) * 0.05, 1) / 3
  const power = 10 ** Math.floor(Math.log10(rough))
  const step = [1, 2, 2.5, 5, 10].map((n) => n * power).find((s) => s >= rough)!
  const first = Math.floor(low / step)
  const last = Math.max(Math.ceil(high / step), first + 2)
  // Multiplying whole steps keeps 0.1 + 0.2 errors out of the labels.
  const ticks = Array.from({ length: last - first + 1 }, (_, i) => Number(((first + i) * step).toFixed(4)))
  return { min: ticks[0]!, max: ticks.at(-1)!, ticks }
}

// ---- Next workout ----

/** The named workout done on a date: at least half of its exercises, the best match wins. */
function workoutOn(done: ReadonlySet<string>, days: readonly TrainingDay[]): string | null {
  let found: { id: string; share: number; count: number } | null = null
  for (const day of days) {
    const count = day.exerciseIds.filter((id) => done.has(id)).length
    const share = count / day.exerciseIds.length
    if (share < 0.5) continue
    if (!found || share > found.share || (share === found.share && count > found.count)) found = { id: day.id, share, count }
  }
  return found?.id ?? null
}

/** The workout that has waited longest; null when one was already done today. */
export function nextWorkout(
  days: readonly TrainingDay[], logs: readonly SetLog[], today: string,
): TrainingDay | null {
  const usable = days.filter((d) => d.exerciseIds.length).sort((a, b) => a.name.localeCompare(b.name, 'et'))
  const byDate = new Map<string, Set<string>>()
  for (const l of logs) {
    if (l.date > today) continue
    const done = byDate.get(l.date)
    if (done) done.add(l.exerciseId)
    else byDate.set(l.date, new Set([l.exerciseId]))
  }
  const last = new Map<string, string>()
  for (const date of [...byDate.keys()].sort()) {
    const id = workoutOn(byDate.get(date)!, usable)
    if (id) last.set(id, date)
  }
  if ([...last.values()].includes(today)) return null
  const since = (d: TrainingDay) => last.get(d.id) ?? ''
  return [...usable].sort((a, b) => since(a).localeCompare(since(b)))[0] ?? null
}

// ---- Backup reminder ----

const BACKUP_DAYS = 14
/** A new user gets a few days before the first reminder. */
const FIRST_DAYS = 3

/** firstEntry is the date of the oldest log, or null when there is nothing to lose. */
export function backupDue(lastBackup: string | null, firstEntry: string | null, today: string): boolean {
  if (!firstEntry) return false
  return lastBackup === null
    ? firstEntry <= addDays(today, -FIRST_DAYS)
    : daysBetween(lastBackup, today) > BACKUP_DAYS
}
