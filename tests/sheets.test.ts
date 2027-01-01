import 'fake-indexeddb/auto'
import { beforeEach, expect, it } from 'vitest'
import { formatRange, sheetPart } from '../src/date'
import { db } from '../src/db'
import { restoreEntry, saveEntry, storyOn, trashEntry } from '../src/entries'
import { monthMarks } from '../src/photos'
import {
  acceptCarry, activeHabits, addDump, addHabit, addTask, addTomorrow, dumpToTask, editSheet, loadSheet, removeTask, setJoy,
  skipCarry, tapJoy, toggleHabit, updateHabit, updateTask, weekRecap,
} from '../src/sheets'

const texts = (l: { text: string }[]) => l.map((x) => x.text)
const offered = async (date: string) => texts((await loadSheet(date)).carry)

beforeEach(async () => {
  for (const t of db.tables) await t.clear()
})

it('Lembar baru disimpan setelah ada isinya', async () => {
  await loadSheet('2027-01-27')
  await editSheet('2027-01-27', () => {})
  expect(await db.sheets.count()).toBe(0)
  await editSheet('2027-01-27', addDump('ide'))
  expect(await db.sheets.count()).toBe(1)
})

it('Isi kepala jadi tugas sekali saja, dan bisa dipakai lagi jika tugasnya dihapus', async () => {
  const d = '2027-01-27'
  await editSheet(d, addDump('telepon'))
  const note = (await loadSheet(d)).dump[0]
  await editSheet(d, dumpToTask(note.id, 't'))
  await editSheet(d, dumpToTask(note.id, 't2'))
  expect((await loadSheet(d)).tasks).toEqual([{ id: 't', text: 'telepon', done: false, when: null }])
  await editSheet(d, removeTask('t'))
  expect((await loadSheet(d)).dump[0].taskId).toBeNull()
})

it('tawaran muncul walaupun hari terlewat, dan tidak hilang sebelum dijawab', async () => {
  await editSheet('2027-01-20', addTomorrow('berkas'))
  await editSheet('2027-01-20', addTask('bensin'))
  await editSheet('2027-01-20', addTask('beres'))
  const done = (await loadSheet('2027-01-20')).tasks.find((t) => t.text === 'beres')!
  await editSheet('2027-01-20', updateTask(done.id, { done: true }))
  expect(await offered('2027-01-25')).toEqual(['berkas', 'bensin'])
  // Hari ini hanya mengisi skor; tawaran belum dijawab.
  await editSheet('2027-01-25', setJoy(4))
  expect(await offered('2027-01-26')).toEqual(['berkas', 'bensin'])
  const [a, b] = (await loadSheet('2027-01-26')).carry
  await editSheet('2027-01-26', acceptCarry(a.id))
  await editSheet('2027-01-26', skipCarry(b.id))
  expect(texts((await loadSheet('2027-01-26')).tasks)).toEqual(['berkas'])
  expect(await offered('2027-01-26')).toEqual([])
  expect(await offered('2027-01-27')).toEqual(['berkas'])
})

it('perubahan belakangan di Lembar kemarin sampai ke Lembar hari ini', async () => {
  await editSheet('2027-01-26', addTask('servis'))
  await editSheet('2027-01-27', setJoy(3))
  await editSheet('2027-01-26', addTomorrow('susulan'))
  expect(await offered('2027-01-27')).toEqual(['servis', 'susulan'])
  const t = (await loadSheet('2027-01-26')).tasks[0]
  await editSheet('2027-01-26', updateTask(t.id, { done: true }))
  expect(await offered('2027-01-27')).toEqual(['susulan'])
  // Yang sudah dilewati tidak muncul lagi.
  await editSheet('2027-01-27', skipCarry((await loadSheet('2027-01-27')).carry[0].id))
  await editSheet('2027-01-26', setJoy(2))
  expect(await offered('2027-01-27')).toEqual([])
})

it('mengubah daftar kebiasaan tidak mengubah Lembar lama', async () => {
  const names = async (d: string) => (await loadSheet(d)).habits.map((h) => h.name)
  await addHabit('Baca', '2027-01-26')
  await addHabit('Lari', '2027-01-26')
  const [baca, lari] = await activeHabits()
  await editSheet('2027-01-26', toggleHabit(baca.id))
  await editSheet('2027-01-27', toggleHabit(baca.id))
  await updateHabit(lari.id, { active: false }, '2027-01-27')
  await updateHabit(baca.id, { name: 'Baca buku' }, '2027-01-27')
  expect(await addHabit('Tidur', '2027-01-27')).toBe(true)
  expect(await addHabit('tidur', '2027-01-27')).toBe(false)
  expect(await names('2027-01-26')).toEqual(['Baca', 'Lari'])
  expect(await names('2027-01-27')).toEqual(['Baca buku', 'Tidur'])
  expect((await loadSheet('2027-01-27')).habits[0].done).toBe(true)
  await addHabit('Lari', '2027-01-27')
  expect((await activeHabits()).at(-1)!.id).toBe(lari.id)
})

it('irisan Bahagia', async () => {
  const d = '2027-01-27'
  const joy = async (slice: number) => {
    await editSheet(d, tapJoy(slice))
    return (await loadSheet(d)).joy
  }
  expect([await joy(5), await joy(5), await joy(1), await joy(1)]).toEqual([5, 4, 1, 0])
})

it('paling banyak satu Cerita per tanggal', async () => {
  const v = (body: string) => ({ entryDate: '2027-01-27', title: '', body, source: 'lembar' as const })
  await saveEntry('a', v('satu'))
  await trashEntry('a')
  expect(await storyOn('2027-01-27')).toBeUndefined()
  await saveEntry('b', v('dua'))
  await restoreEntry('a')
  expect((await db.entries.get('a'))!.source).toBe('editor')
  await saveEntry('c', { ...v('tiga'), entryDate: '2027-01-26' })
  await saveEntry('c', { ...v('tiga') })
  expect((await storyOn('2027-01-27'))!.id).toBe('b')
  expect((await db.entries.get('c'))!.source).toBe('editor')
})

it('Rekap: minggu lengkap terakhir, hari kosong tidak ikut rata-rata', async () => {
  // 27 Januari 2027 hari Rabu; minggu lengkap terakhir 17-23.
  await addHabit('Baca', '2027-01-17')
  const [h] = await activeHabits()
  await editSheet('2027-01-17', setJoy(0))
  await editSheet('2027-01-18', setJoy(7))
  await editSheet('2027-01-19', toggleHabit(h.id))
  await editSheet('2027-01-24', setJoy(8))
  await saveEntry('s', { entryDate: '2027-01-23', title: '', body: 'kucing', source: 'lembar' })
  await saveEntry('n', { entryDate: '2027-01-22', title: '', body: 'catatan biasa' })
  const r = await weekRecap('2027-01-27')
  expect(r.start).toBe('2027-01-17')
  expect([r.average, r.scored]).toEqual([3.5, 2])
  expect(r.days.map((d) => d.joy)).toEqual([0, 7, null, null, null, null, null])
  expect(r.days.map((d) => d.filled)).toEqual([true, true, true, false, false, false, true])
  expect(r.days[6].story).toBe('kucing')
  expect(r.habits).toEqual([{ id: h.id, name: 'Baca', week: [false, false, true, false, false, false, false] }])
  expect((await weekRecap('2027-01-24')).start).toBe('2027-01-17')
  expect((await weekRecap('2027-01-23')).start).toBe('2027-01-10')
})

it('tanggal yang hanya punya Lembar diberi tanda di Kalender', async () => {
  await editSheet('2027-01-27', setJoy(0))
  expect([...(await monthMarks('2027-01'))]).toEqual([['2027-01-27', { count: 0 }]])
})

it('jam Lembar dan rentang minggu', () => {
  const part = (h: number) => sheetPart(15, new Date(2027, 0, 27, h), 4)
  expect([part(4), part(14), part(15), part(23), part(1)]).toEqual(['pagi', 'pagi', 'malam', 'malam', 'malam'])
  expect([formatRange('2027-01-17', '2027-01-23'), formatRange('2026-12-27', '2027-01-02')]).toEqual(['17-23 Januari', '27 Des-2 Jan'])
})
