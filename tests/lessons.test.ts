import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createBackup, parseBackup } from '../src/lib/db/backup'
import { AppDb } from '../src/lib/db/db'
import { parseCalendar, type LessonInput } from '../src/lib/ics'
import { importLessons, joinLessons, loadLessonDay } from '../src/lib/lessons'

const event = (...lines: string[]) => ['BEGIN:VEVENT', ...lines, 'END:VEVENT']
const ics = (...lines: string[]) => ['BEGIN:VCALENDAR', 'VERSION:2.0', ...lines, 'END:VCALENDAR'].join('\r\n')
const times = ['DTSTART:20270104T083000', 'DTEND:20270104T091500']
const lesson = (date: string, start: string, end: string, name = 'Keemia', room = 'A1'): LessonInput =>
  ({ date, start, end, name, room })

describe('parseCalendar', () => {
  it('reads local, zoned and UTC times', () => {
    const { lessons } = parseCalendar(ics(
      ...event(...times, 'SUMMARY:Keemia', 'LOCATION:A1'),
      ...event('DTSTART;TZID=Europe/Tallinn:20270104T101500', 'DTEND;TZID="Europe/Tallinn":20270104T110000', 'SUMMARY:Ajalugu'),
      ...event('DTSTART:20270104T103000Z', 'DTEND:20270104T111500Z', 'SUMMARY:UTC'),
    ))!
    expect(lessons.slice(0, 2)).toEqual([
      lesson('2027-01-04', '08:30', '09:15'), lesson('2027-01-04', '10:15', '11:00', 'Ajalugu', ''),
    ])
    const utc = new Date(Date.UTC(2027, 0, 4, 10, 30))
    expect(lessons[2]!.start).toBe(utc.toTimeString().slice(0, 5))
  })

  it('unfolds lines, unescapes text and ignores alarms inside an event', () => {
    const text = ics(...event(...times, 'SUMMARY:Keel\\, kirjan', ' dus', 'LOCATION:B2\\; saal',
      'BEGIN:VALARM', 'SUMMARY:Alarm', 'END:VALARM'))
    expect(parseCalendar(text)!.lessons).toEqual([lesson('2027-01-04', '08:30', '09:15', 'Keel, kirjandus', 'B2; saal')])
  })

  it('drops cancelled, all-day, duplicate and repeating events', () => {
    const r = parseCalendar(ics(
      ...event(...times, 'SUMMARY:X', 'STATUS:CANCELLED'),
      ...event('DTSTART;VALUE=DATE:20270104', 'DTEND;VALUE=DATE:20270105', 'SUMMARY:Vaheaeg'),
      ...event(...times, 'SUMMARY:Keemia'), ...event(...times, 'SUMMARY:Keemia'),
      ...event(...times, 'SUMMARY:Kordus', 'RRULE:FREQ=WEEKLY'),
    ))!
    expect(r.lessons.map((l) => l.name)).toEqual(['Keemia'])
    expect(r.skipped).toBe(1)
  })

  it.each(['', 'tere', '<html></html>', '{"a":1}'])('rejects "%s"', (text) => expect(parseCalendar(text)).toBeNull())
})

describe('lessons', () => {
  let db: AppDb
  beforeEach(() => void (db = new AppDb('lessons-test')))
  afterEach(() => db.delete())
  const dates = async () => (await db.lessons.orderBy('date').toArray()).map((l) => `${l.date} ${l.name}`)

  it('replaces covered dates, keeps later ones and drops the past', async () => {
    await importLessons(db, [lesson('2027-01-04', '08:30', '09:15'), lesson('2027-01-05', '08:30', '09:15'), lesson('2027-01-12', '08:30', '09:15')], '2027-01-04')
    await importLessons(db, [lesson('2027-01-01', '08:30', '09:15', 'Vana'), lesson('2027-01-05', '10:15', '11:00', 'Uus')], '2027-01-05')
    expect(await dates()).toEqual(['2027-01-05 Uus', '2027-01-12 Keemia'])
    expect(parseBackup(JSON.stringify(await createBackup(db))).tables.lessons).toHaveLength(2)
  })

  it('keeps today when the file starts later, and clears it when the file covers it', async () => {
    await importLessons(db, [lesson('2027-01-08', '08:30', '09:15', 'Reede')], '2027-01-08')
    await importLessons(db, [lesson('2027-01-11', '08:30', '09:15')], '2027-01-08')
    expect(await dates()).toEqual(['2027-01-08 Reede', '2027-01-11 Keemia'])
    await importLessons(db, [lesson('2027-01-07', '08:30', '09:15'), lesson('2027-01-11', '08:30', '09:15')], '2027-01-08')
    expect(await dates()).toEqual(['2027-01-11 Keemia'])
  })

  it('changes nothing when there are no upcoming lessons', async () => {
    await importLessons(db, [lesson('2027-01-05', '08:30', '09:15')], '2027-01-04')
    expect(await importLessons(db, [lesson('2027-01-01', '08:30', '09:15')], '2027-01-04')).toBe(0)
    expect(await dates()).toHaveLength(1)
  })

  it('shows today until the last lesson ends, then the next day', async () => {
    await importLessons(db, [lesson('2027-01-04', '08:30', '09:15'), lesson('2027-01-07', '10:15', '11:00')], '2027-01-04')
    expect((await loadLessonDay(db, '2027-01-04', '09:14'))!.date).toBe('2027-01-04')
    expect((await loadLessonDay(db, '2027-01-04', '09:15'))!.date).toBe('2027-01-07')
    expect(await loadLessonDay(db, '2027-01-08', '08:00')).toBeNull()
  })

  it('joins back-to-back periods but not across a break or room change', () => {
    const joined = joinLessons([
      lesson('2027-01-04', '09:15', '10:00'), lesson('2027-01-04', '08:30', '09:15'),
      lesson('2027-01-04', '10:15', '11:00'), lesson('2027-01-04', '11:00', '11:45', 'Keemia', 'B2'),
    ])
    expect(joined.map((l) => `${l.start}-${l.end}`)).toEqual(['08:30-10:00', '10:15-11:00', '11:00-11:45'])
  })
})
