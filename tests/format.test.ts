import { describe, expect, it } from 'vitest'
import { localDate } from '../src/lib/dates'
import { parseHttpsUrl } from '../src/lib/url'
import { formatDecimal, formatMoney, parseDecimal } from '../src/lib/numbers'

describe('parseDecimal', () => {
  it.each([['12,5', 12.5], ['12.5', 12.5], ['1 200', 1200], ['12,', 12], [',5', 0.5], ['0', 0]])(
    'reads %s', (text, n) => expect(parseDecimal(text)).toBe(n))
  it.each(['', ',', '-5', '1e3', '1,2,3', 'abc'])('rejects "%s"', (text) =>
    expect(parseDecimal(text)).toBeNull())
})

describe('formatDecimal', () => {
  it('uses a comma and drops trailing zeros', () => {
    expect(formatDecimal(12.5)).toBe('12,5')
    expect(formatDecimal(20)).toBe('20')
    expect(formatDecimal(0.1 + 0.2)).toBe('0,3')
  })
})

it('formatMoney always shows cents', () => {
  expect(formatMoney(25.5)).toBe('25,50')
  expect(formatMoney(3)).toBe('3,00')
})

describe('parseHttpsUrl', () => {
  it('keeps a hash route and trims', () =>
    expect(parseHttpsUrl(' https://example.ee/#/group/1 ')).toBe('https://example.ee/#/group/1'))
  it.each(['', 'example.ee', 'http://example.ee', 'javascript:alert(1)', 5, null])('rejects %s', (v) =>
    expect(parseHttpsUrl(v)).toBeNull())
})

describe('localDate', () => {
  it('uses the local calendar day just after midnight', () => {
    expect(localDate(new Date(2027, 0, 5, 0, 10))).toBe('2027-01-05')
  })
})
