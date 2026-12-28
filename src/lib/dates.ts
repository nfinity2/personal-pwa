/** Local calendar date as YYYY-MM-DD (toISOString would give the UTC date). */
export function localDate(d = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

const longDate = new Intl.DateTimeFormat('et-EE', { weekday: 'long', day: 'numeric', month: 'long' })
const dateTime = new Intl.DateTimeFormat('et-EE', { dateStyle: 'medium', timeStyle: 'short' })

export const formatLongDate = (d: Date): string => longDate.format(d)
export const formatDateTime = (iso: string): string => dateTime.format(new Date(iso))
