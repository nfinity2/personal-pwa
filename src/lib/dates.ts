/** Local calendar date as YYYY-MM-DD (toISOString would give the UTC date). */
export function localDate(d = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

const longDate = new Intl.DateTimeFormat('et-EE', { weekday: 'long', day: 'numeric', month: 'long' })
const dateTime = new Intl.DateTimeFormat('et-EE', { dateStyle: 'medium', timeStyle: 'short' })

export const formatLongDate = (d: Date): string => longDate.format(d)
export const formatDateTime = (iso: string): string => dateTime.format(new Date(iso))

/** Parses YYYY-MM-DD as local noon, which is safe from daylight saving shifts. */
export const parseDate = (date: string): Date => new Date(`${date}T12:00:00`)

export function addDays(date: string, days: number): string {
  const d = parseDate(date)
  d.setDate(d.getDate() + days)
  return localDate(d)
}

/** Whole days from a to b. */
export const daysBetween = (a: string, b: string): number =>
  Math.round((parseDate(b).getTime() - parseDate(a).getTime()) / 86_400_000)

/** 1 = Monday ... 7 = Sunday. */
export const weekday = (date: string): number => parseDate(date).getDay() || 7

const shortDate = new Intl.DateTimeFormat('et-EE', { day: 'numeric', month: 'short' })
const dayName = new Intl.DateTimeFormat('et-EE', { weekday: 'long' })

/** "28. dets" */
export const formatShortDate = (date: string): string => shortDate.format(parseDate(date))
const dayMonth = new Intl.DateTimeFormat('et-EE', { day: 'numeric', month: 'long' })
/** "28. detsember" */
export const formatDayMonth = (date: string): string => dayMonth.format(parseDate(date))
/** "esmaspäev" */
export const formatWeekday = (date: string): string => dayName.format(parseDate(date))
