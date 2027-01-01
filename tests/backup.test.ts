import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { openPhoto } from '../src/cipher'
import { BackupError, createBackup, expectedHash, mergeBackup, open, readBackup, seal } from '../src/backup'
import { db, type Entry } from '../src/db'
import { placeEntry, recentEntries, saveEntry, trashEntry } from '../src/entries'
import { addPhoto, monthMarks, photosOf, removePhoto, setCover } from '../src/photos'
import { addHabit, addTask, editSheet, setJoy } from '../src/sheets'
import { backupReminder, setSetting } from '../src/settings'

const PASS = 'sandi-rahasia'
const FAST = 1000 // Iterasi rendah agar tes cepat; nilai asli dipakai di tes alur.
const enc = (s: string) => new Blob([s])
const bytes = async (b: Blob) => new Uint8Array(await b.arrayBuffer())
const kind = (k: string) => expect.objectContaining({ kind: k })
const entry = (id: string, patch: Partial<Entry> = {}): Entry => ({
  id, entryDate: '2027-01-27', title: '', body: id, source: 'editor', tags: [],
  createdAt: '2027-01-27T01:00:00.000Z', updatedAt: '2027-01-27T01:00:00.000Z', deletedAt: null, ...patch,
})

/** Betulkan SHA-256 di ekor, seperti yang dilakukan orang yang sengaja mengubah file. */
const resign = async (file: Blob) => new Blob([file.slice(0, -32), await expectedHash(file, 3)])

beforeEach(async () => {
  await db.entries.clear()
  await db.settings.clear()
  await db.photos.clear()
  await db.dayCovers.clear()
  await db.sheets.clear()
  await db.habitList.clear()
})

describe('file cadangan', () => {
  it('mengembalikan isi yang sama, termasuk Sampah', async () => {
    await saveEntry('a', { entryDate: '2027-01-27', title: 'Judul ✨', body: 'Baris 1\nBaris 2 "kutip"' })
    await saveEntry('b', { entryDate: '2027-01-20', title: '', body: 'terhapus' })
    await trashEntry('b')
    const before = await db.entries.toArray()
    const file = await createBackup(PASS, new Date(), FAST)
    await db.entries.clear()
    const data = await readBackup(file, PASS)
    expect(await mergeBackup(data)).toEqual({ added: 2, updated: 0, same: 0, photos: 0, sheets: 0 })
    expect(await db.entries.toArray()).toEqual(before)
  })

  it('tidak memuat isi yang terbaca dan selalu berbeda walaupun isinya sama', async () => {
    await saveEntry('a', { entryDate: '2027-01-27', title: '', body: 'RAHASIA SEKALI' })
    const [x, y] = [await createBackup(PASS, new Date(0), FAST), await createBackup(PASS, new Date(0), FAST)]
    expect(new TextDecoder('latin1').decode(await bytes(x))).not.toMatch(/RAHASIA|2027|entryDate|sandi/)
    expect(await bytes(x)).not.toEqual(await bytes(y))
  })

  it('menolak kata sandi salah, file lain, file rusak, dan versi lebih baru', async () => {
    const file = await createBackup(PASS, new Date(), FAST)
    await expect(readBackup(file, 'sandi-rahasiA')).rejects.toEqual(kind('password'))
    await expect(readBackup(enc('catatan belanja biasa'), PASS)).rejects.toEqual(kind('not-backup'))
    await expect(readBackup(new Blob(), PASS)).rejects.toEqual(kind('not-backup'))
    for (const cut of [10, 40, file.size - 1]) await expect(readBackup(file.slice(0, cut), PASS)).rejects.toEqual(kind('damaged'))
    const raw = await bytes(file)
    for (let i = 8; i < raw.length; i += 7) {
      const bad = raw.slice()
      bad[i] ^= 1
      await expect(readBackup(new Blob([bad]), PASS)).rejects.toBeInstanceOf(BackupError)
    }
    raw[8] = 4
    await expect(readBackup(await resign(new Blob([raw])), PASS)).rejects.toEqual(kind('newer'))
  })

  it('siap untuk beberapa bagian dan menolak bagian yang hilang', async () => {
    const parts = [enc('{}'), new Blob([crypto.getRandomValues(new Uint8Array(5000))]), new Blob()]
    const file = await seal(parts, PASS, FAST)
    expect(await Promise.all((await open(file, PASS)).map(bytes))).toEqual(await Promise.all(parts.map(bytes)))
    // Buang bagian terakhir (4 + 12 + 16 byte) lalu perbaiki SHA-256: harus tetap ketahuan.
    const cut = new Blob([file.slice(0, -64), new Uint8Array(32)])
    await expect(open(await resign(cut), PASS)).rejects.toEqual(kind('damaged'))
  })

  it('menolak isi yang strukturnya salah', async () => {
    for (const bad of [null, {}, { createdAt: '2027-01-01T00:00:00Z', entries: [{ ...entry('a'), entryDate: '2027-02-30' }] }])
      await expect(readBackup(await seal([enc(JSON.stringify(bad))], PASS, FAST), PASS)).rejects.toEqual(kind('damaged'))
  })
})

it('tetap bisa membuka cadangan dari Tahap 2', async () => {
  const data = await readBackup(new Blob([readFileSync('tests/contoh/cadangan-v1.txt')]), 'sandi-contoh')
  expect(data.entries.map((e) => [e.id, e.title, e.body, !!e.deletedAt])).toEqual([['a', 'Judul lama', 'Isi dari Tahap 2', false], ['b', '', 'Di Sampah', true]])
  expect(await mergeBackup(data)).toEqual({ added: 2, updated: 0, same: 0, photos: 0, sheets: 0 })
})

it('tetap bisa membuka cadangan dari Tahap 3', async () => {
  await mergeBackup(await readBackup(new Blob([readFileSync('tests/contoh/cadangan-v2.txt')]), 'sandi-contoh'))
  expect(await db.entries.toArray()).toMatchObject([{ id: 'a', title: 'Berfoto', tags: ['lama'] }])
  expect(await (await openPhoto((await photosOf(['a']))[0], 'blob')).text()).toBe('besar')
  expect(await db.dayCovers.count()).toBe(1)
})

it('Lembar dan kebiasaan ikut, tanpa menimpa Lembar yang lebih baru', async () => {
  const at = (h: number) => new Date(Date.UTC(2027, 0, 27, h))
  await addHabit('Baca', '2027-01-27')
  await editSheet('2027-01-26', addTask('lama'), at(1))
  await editSheet('2027-01-27', setJoy(5), at(2))
  const all = async () => [await db.sheets.toArray(), await db.habitList.toArray()]
  const before = await all()
  const file = await createBackup(PASS, new Date(), FAST)
  await db.sheets.clear()
  await db.habitList.clear()
  expect(await mergeBackup(await readBackup(file, PASS))).toMatchObject({ sheets: 2 })
  expect(await all()).toEqual(before)
  await editSheet('2027-01-27', setJoy(7), at(3))
  expect(await mergeBackup(await readBackup(file, PASS))).toMatchObject({ sheets: 0 })
  expect((await db.sheets.get('2027-01-27'))!.joy).toBe(7)
  expect(await db.habitList.count()).toBe(1)
})

it('dua Cerita di tanggal yang sama: terbaru tetap Cerita, lainnya jadi catatan biasa', async () => {
  const story = (body: string) => ({ entryDate: '2027-01-27', title: '', body, source: 'lembar' as const })
  await saveEntry('cadangan', story('satu'), new Date('2027-01-27T05:00:00Z'))
  const file = await createBackup(PASS, new Date(), FAST)
  await db.entries.clear()
  await saveEntry('hp', story('dua'), new Date('2027-01-27T06:00:00Z'))
  await mergeBackup(await readBackup(file, PASS))
  expect((await db.entries.toArray()).map((e) => [e.id, e.body, e.source])).toEqual([['cadangan', 'satu', 'editor'], ['hp', 'dua', 'lembar']])
})

it('mengembalikan foto dan sampul, tanpa mengganti sampul yang sudah dipilih di HP', async () => {
  const image = (s: string) => ({ blob: new Blob([`besar ${s}`]), thumb: new Blob([`kecil ${s}`]) })
  await addPhoto('a', { entryDate: '2027-01-27', title: '', body: 'x' }, image('1'))
  const second = await addPhoto('a', { entryDate: '2027-01-27', title: '', body: 'x' }, image('2'))
  await setCover('2027-01-27', second.id)
  const file = await createBackup(PASS, new Date(), FAST)
  const texts = async () => Promise.all((await photosOf(['a'])).flatMap((p) => [openPhoto(p, 'blob'), openPhoto(p, 'thumb')].map(async (b) => (await b).text())))
  const before = await texts()
  for (const t of [db.entries, db.photos, db.dayCovers]) await t.clear()
  expect(await mergeBackup(await readBackup(file, PASS))).toMatchObject({ added: 1, photos: 2 })
  expect(await texts()).toEqual(before)
  expect((await monthMarks('2027-01')).get('2027-01-27')).toMatchObject({ count: 2, cover: { id: second.id } })
  // Foto yang terhapus kembali; sampul pilihan di HP dipertahankan.
  const [first] = await photosOf(['a'])
  await removePhoto(second.id)
  await setCover('2027-01-27', first.id)
  expect(await mergeBackup(await readBackup(file, PASS))).toMatchObject({ same: 1, photos: 1 })
  expect((await db.dayCovers.get('2027-01-27'))!.photoId).toBe(first.id)
})

describe('penggabungan', () => {
  const later = '2027-01-28T01:00:00.000Z'

  it('memakai versi terbaru dan tidak menghapus yang sudah ada', async () => {
    await db.entries.bulkAdd([entry('hanya-di-hp'), entry('baru-di-hp', { body: 'hp', updatedAt: later }), entry('lama-di-hp', { body: 'hp' })])
    const result = await mergeBackup({
      createdAt: later,
      photos: [],
      covers: [],
      sheets: [],
      habits: [],
      entries: [entry('baru-di-hp', { body: 'file' }), entry('lama-di-hp', { body: 'file', updatedAt: later }), entry('tambahan')],
    })
    expect(result).toEqual({ added: 1, updated: 1, same: 1, photos: 0, sheets: 0 })
    const all = Object.fromEntries((await db.entries.toArray()).map((e) => [e.id, e.body]))
    expect(all).toEqual({ 'hanya-di-hp': 'hanya-di-hp', 'baru-di-hp': 'hp', 'lama-di-hp': 'file', tambahan: 'tambahan' })
  })

  it('tidak mengubah apa pun jika gagal di tengah', async () => {
    await db.entries.add(entry('a', { body: 'asli' }))
    const put = IDBObjectStore.prototype.put
    let n = 0
    const spy = vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(function (this: IDBObjectStore, ...args) {
      if (++n === 2) throw new DOMException('penuh', 'QuotaExceededError')
      return put.apply(this, args)
    })
    await expect(mergeBackup({ createdAt: later, photos: [], covers: [], sheets: [], habits: [], entries: [entry('a', { body: 'ganti', updatedAt: later }), entry('b'), entry('c')] })).rejects.toThrow()
    spy.mockRestore()
    expect(n).toBeGreaterThan(1)
    expect((await db.entries.toArray()).map((e) => e.body)).toEqual(['asli'])
  })
})

it('mengingatkan setelah lebih dari 14 hari', async () => {
  const day = (n: number) => new Date(Date.parse('2027-01-01T00:00:00Z') + n * 86_400_000)
  expect(await backupReminder(day(99))).toBeNull()
  await saveEntry('a', { entryDate: '2027-01-01', title: '', body: 'x' }, day(0))
  expect(await backupReminder(day(14))).toBeNull()
  expect(await backupReminder(day(15))).toMatch(/belum pernah/)
  await setSetting('lastBackupAt', day(15).toISOString())
  expect(await backupReminder(day(29))).toBeNull()
  expect(await backupReminder(day(30))).toBe('Cadangan terakhir 15 hari lalu.')
  await setSetting('reminderClosedAt', day(30).toISOString())
  expect(await backupReminder(day(31))).toBeNull()
  expect(await backupReminder(day(33))).toBe('Cadangan terakhir 18 hari lalu.')
})

it('urutan hasil seretan ikut dalam cadangan', async () => {
  await db.entries.bulkAdd([entry('a'), entry('b', { createdAt: '2027-01-27T02:00:00.000Z' })])
  await placeEntry('a', 0)
  const file = await createBackup(PASS, new Date(), FAST)
  await db.entries.clear()
  await mergeBackup(await readBackup(file, PASS))
  expect((await recentEntries(5)).map((e) => e.id)).toEqual(['a', 'b'])
})
