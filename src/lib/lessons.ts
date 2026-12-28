import type { AppDb } from './db/db'
import type { Lesson } from './db/schema'
import type { LessonInput } from './ics'
import { newId } from './id'

const byTime = (a: LessonInput, b: LessonInput) =>
  `${a.date}${a.start}${a.name}` < `${b.date}${b.start}${b.name}` ? -1 : 1

/**
 * Replaces the dates that the import covers and drops past days. Later dates
 * from an earlier import stay, since a file may hold a single week.
 * Returns how many lessons were stored.
 */
export function importLessons(db: AppDb, lessons: LessonInput[], today: string): Promise<number> {
  const upcoming = lessons.filter((l) => l.date >= today)
  if (!upcoming.length) return Promise.resolve(0)
  // Past dates in the file count too: they show that it covers today.
  const dates = lessons.map((l) => l.date).sort()
  return db.transaction('rw', db.lessons, async () => {
    await db.lessons.where('date').below(today).delete()
    await db.lessons.where('date').between(dates[0], dates.at(-1), true, true).delete()
    await db.lessons.bulkAdd(upcoming.map((l) => ({ ...l, id: newId() })))
    return upcoming.length
  })
}

/** Joins back-to-back periods of the same lesson into one. */
export function joinLessons(lessons: LessonInput[]): LessonInput[] {
  const out: LessonInput[] = []
  for (const lesson of [...lessons].sort(byTime)) {
    const before = out.find(
      (l) => l.date === lesson.date && l.name === lesson.name && l.room === lesson.room && l.end === lesson.start,
    )
    if (before) before.end = lesson.end
    else out.push({ ...lesson })
  }
  return out
}

export interface LessonDay {
  date: string
  lessons: LessonInput[]
}

/** Today's lessons, or the next day that has any once today is over. */
export async function loadLessonDay(db: AppDb, today: string, time: string): Promise<LessonDay | null> {
  const next = await db.lessons.where('date').aboveOrEqual(today).sortBy('date')
  const open = next.find((l: Lesson) => l.date > today || l.end > time)
  if (!open) return null
  return { date: open.date, lessons: joinLessons(next.filter((l) => l.date === open.date)) }
}

export async function lastLessonDate(db: AppDb): Promise<string | null> {
  return (await db.lessons.orderBy('date').last())?.date ?? null
}
