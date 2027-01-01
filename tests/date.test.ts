import { describe, expect, it } from 'vitest'
import { addMonths, formatFullDate, formatTime, isDate, journalDate, monthGrid } from '../src/date'

const at = (y: number, m: number, d: number, h: number, min = 0, s = 0) => new Date(y, m - 1, d, h, min, s)

describe('journalDate', () => {
  it.each([
    ['00.30 masih kemarin', at(2027, 1, 28, 0, 30), '2027-01-27'],
    ['03.59.59 masih kemarin', at(2027, 1, 28, 3, 59, 59), '2027-01-27'],
    ['04.00 sudah hari baru', at(2027, 1, 28, 4), '2027-01-28'],
    ['23.59 tetap hari itu', at(2027, 1, 28, 23, 59), '2027-01-28'],
    ['awal bulan', at(2027, 3, 1, 1), '2027-02-28'],
    ['tahun kabisat', at(2028, 3, 1, 1), '2028-02-29'],
    ['tahun baru', at(2027, 1, 1, 2), '2026-12-31'],
  ])('%s', (_, now, expected) => expect(journalDate(now)).toBe(expected))

  it('mengikuti jam pergantian lain', () => {
    expect(journalDate(at(2027, 1, 28, 0, 30), 0)).toBe('2027-01-28')
    expect(journalDate(at(2027, 1, 28, 5), 6)).toBe('2027-01-27')
  })
})

it('format Indonesia dan jam sebenarnya', () => {
  expect(formatFullDate('2027-01-27')).toBe('Rabu, 27 Januari 2027')
  expect(formatTime(at(2027, 1, 28, 0, 30).toISOString())).toBe('00.30')
})

it('menolak tanggal yang tidak ada', () => {
  expect(isDate('2027-02-28')).toBe(true)
  for (const bad of ['2027-02-30', '2027-13-01', '', 'abc', null, undefined]) expect(isDate(bad)).toBe(false)
})

it('menyusun kotak bulan mulai hari Minggu', () => {
  const jan = monthGrid('2027-01') // 1 Januari 2027 hari Jumat
  expect(jan.slice(0, 6)).toEqual([null, null, null, null, null, '2027-01-01'])
  expect(jan.at(-1)).toBe('2027-01-31')
  expect(monthGrid('2028-02').filter(Boolean)).toHaveLength(29)
})

it('menggeser bulan melewati pergantian tahun', () => {
  expect(addMonths('2027-01', -1)).toBe('2026-12')
  expect(addMonths('2026-12', 1)).toBe('2027-01')
})
