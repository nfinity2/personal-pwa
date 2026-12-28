import { localDate } from './dates'
import type { Lesson } from './db/schema'

export type LessonInput = Omit<Lesson, 'id'>

export interface ParsedCalendar {
  lessons: LessonInput[]
  /** Repeating events, which are not supported; a school timetable lists every lesson. */
  skipped: number
}

const clock = (d: Date) =>
  `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`

/** UTC times become local. Zoned and floating times are taken as local: phone and school share a zone. */
function parseTime(value: string): Date | null {
  const m = /^(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d)?(Z)?$/.exec(value.trim())
  if (!m) return null
  const [y, mo, d, h, mi] = m.slice(1, 6).map(Number) as [number, number, number, number, number]
  return m[7] ? new Date(Date.UTC(y, mo - 1, d, h, mi)) : new Date(y, mo - 1, d, h, mi)
}

const unescape = (text: string) =>
  text.replace(/\\([nN,;\\])/g, (_, c: string) => (c.toLowerCase() === 'n' ? ' ' : c)).trim()

/** Reads lessons from iCalendar text; null when the text is not a calendar. */
export function parseCalendar(text: string): ParsedCalendar | null {
  if (!/^\s*BEGIN:VCALENDAR/i.test(text.replace(/^\uFEFF/, ''))) return null
  // Long lines are folded: a line break followed by a space or tab.
  const lines = text.replace(/\r\n?/g, '\n').replace(/\n[ \t]/g, '').split('\n')

  const lessons = new Map<string, LessonInput>()
  let skipped = 0
  let event: Record<string, string> | null = null
  let nested = 0
  for (const line of lines) {
    const m = /^([A-Za-z-]+)((?:;(?:"[^"]*"|[^":])*)?):(.*)$/.exec(line)
    if (!m) continue
    const key = m[1]!.toUpperCase()
    const value = m[3]!
    if (key === 'BEGIN' && value.trim() === 'VEVENT') {
      event = {}
      nested = 0
    } else if (!event) continue
    else if (key === 'BEGIN') nested++
    else if (key === 'END' && value.trim() !== 'VEVENT') nested--
    else if (key === 'END') {
      const start = parseTime(event.DTSTART ?? '')
      const end = parseTime(event.DTEND ?? '')
      const name = unescape(event.SUMMARY ?? '')
      if (event.RRULE) skipped++
      // All-day events have no time and are not lessons.
      else if (start && end && end > start && name && event.STATUS?.trim() !== 'CANCELLED') {
        const lesson = {
          date: localDate(start), start: clock(start), end: clock(end), name, room: unescape(event.LOCATION ?? ''),
        }
        lessons.set(Object.values(lesson).join('|'), lesson)
      }
      event = null
    } else if (nested === 0) event[key] = value
  }
  return { lessons: [...lessons.values()], skipped }
}
