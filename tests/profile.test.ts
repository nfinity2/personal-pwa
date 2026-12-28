import { describe, expect, it } from 'vitest'
import { DEFAULT_SETTINGS, TABLES } from '../src/lib/db/schema'
import { weightTrend } from '../src/lib/profile'
import { contrast, DEFAULT_ACCENT, DEFAULT_BACKGROUND, themeTokens } from '../src/lib/theme'

describe('themeTokens', () => {
  const colors = ['#ffffff', '#000000', '#ff0000', '#0000ff', '#00ff00', '#808080', DEFAULT_ACCENT, DEFAULT_BACKGROUND]
  it('keeps the default colours', () =>
    expect(themeTokens(DEFAULT_ACCENT, DEFAULT_BACKGROUND)).toMatchObject({ '--bg': DEFAULT_BACKGROUND, '--accent': DEFAULT_ACCENT }))
  it('keeps text readable for every pick', () => {
    for (const accent of colors)
      for (const background of colors) {
        const t = themeTokens(accent, background)
        expect(contrast('#eceeea', t['--raised']!)).toBeGreaterThanOrEqual(10)
        expect(contrast('#a0a8ac', t['--raised']!)).toBeGreaterThanOrEqual(4.5)
        expect(contrast(t['--accent']!, t['--raised']!)).toBeGreaterThanOrEqual(4.5)
        expect(contrast(t['--accent']!, t['--on-accent']!)).toBeGreaterThanOrEqual(4.5)
      }
  })
})

describe('weightTrend', () => {
  it('compares with the oldest entry of the last month and ignores future ones', () => {
    const logs = [
      { date: '2026-12-28', kg: 72.4 }, { date: '2026-10-01', kg: 60 }, { date: '2026-12-01', kg: 71.1 }, { date: '2027-02-01', kg: 90 },
    ]
    expect(weightTrend(logs, '2026-12-28')).toEqual({ today: 72.4, last: logs[0], change: 1.3, since: '2026-12-01' })
    expect(weightTrend(logs, '2026-12-30').today).toBeNull()
    expect(weightTrend([logs[0]!], '2026-12-28').change).toBeNull()
    expect(weightTrend([], '2026-12-28').last).toBeNull()
  })
})

it('settings accept old rows and reject broken colours', () => {
  const valid = TABLES.settings!.isValid
  expect(valid({ id: 'app' })).toBe(true)
  expect(valid({ ...DEFAULT_SETTINGS, goal: 'gain', birthYear: 2008 })).toBe(true)
  expect(valid({ ...DEFAULT_SETTINGS, accent: 'red' })).toBe(false)
  expect(TABLES.images!.isValid({ id: 'background', data: 'https://example.ee/x.jpg' })).toBe(false)
})
