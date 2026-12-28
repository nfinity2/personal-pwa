import { describe, expect, it } from 'vitest'
import type { Todo } from '../src/lib/db/schema'
import { dueLabel, splitTodos } from '../src/lib/today'

const todo = (id: string, due: string | null, doneAt: string | null = null): Todo => ({
  id, text: id, due, createdAt: `2027-01-04T10:00:0${id}.000Z`, doneAt,
})

describe('splitTodos', () => {
  it('sorts open by due date with undated last, done newest first', () => {
    const { open, done } = splitTodos([
      todo('1', null), todo('2', '2027-01-09'), todo('3', '2027-01-05'), todo('4', '2027-01-05'),
      todo('5', null, '2027-01-04T11:00:00.000Z'), todo('6', null, '2027-01-04T12:00:00.000Z'),
    ])
    expect(open.map((t) => t.id)).toEqual(['3', '4', '2', '1'])
    expect(done.map((t) => t.id)).toEqual(['6', '5'])
  })
})

describe('dueLabel', () => {
  it.each([
    ['2027-01-04', 'täna'], ['2027-01-05', 'homme'], ['2027-01-07', 'neljapäev'],
    ['2027-01-11', '11. jaan'], ['2027-01-02', '2. jaan'],
  ])('%s is %s', (due, label) => expect(dueLabel(due, '2027-01-04')).toMatch(new RegExp(`^${label}`)))
})
