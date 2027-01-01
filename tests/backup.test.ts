import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { BackupError, createBackup, mergeBackup, open, readBackup, seal } from '../src/backup'
import { db, type Entry } from '../src/db'
import { saveEntry, trashEntry } from '../src/entries'
import { backupReminder, setSetting } from '../src/settings'

const PASS = 'sandi-rahasia'
const FAST = 1000 // Iterasi rendah agar tes cepat; nilai asli dipakai di tes alur.
const enc = (s: string) => new TextEncoder().encode(s)
const kind = (k: string) => expect.objectContaining({ kind: k })
const entry = (id: string, patch: Partial<Entry> = {}): Entry => ({
  id, entryDate: '2027-01-27', title: '', body: id, source: 'editor', tags: [],
  createdAt: '2027-01-27T01:00:00.000Z', updatedAt: '2027-01-27T01:00:00.000Z', deletedAt: null, ...patch,
})

async function resign(file: Uint8Array<ArrayBuffer>) {
  const body = file.slice(0, -32)
  const out = new Uint8Array(body.length + 32)
  out.set(body)
  out.set(new Uint8Array(await crypto.subtle.digest('SHA-256', body)), body.length)
  return out
}

beforeEach(async () => {
  await db.entries.clear()
  await db.settings.clear()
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
    expect(await mergeBackup(data)).toEqual({ added: 2, updated: 0, same: 0 })
    expect(await db.entries.toArray()).toEqual(before)
  })

  it('tidak memuat isi yang terbaca dan selalu berbeda walaupun isinya sama', async () => {
    await saveEntry('a', { entryDate: '2027-01-27', title: '', body: 'RAHASIA SEKALI' })
    const [x, y] = [await createBackup(PASS, new Date(0), FAST), await createBackup(PASS, new Date(0), FAST)]
    expect(new TextDecoder('latin1').decode(x)).not.toMatch(/RAHASIA|2027|entryDate|sandi/)
    expect(x).not.toEqual(y)
  })

  it('menolak kata sandi salah, file lain, file rusak, dan versi lebih baru', async () => {
    const file = await createBackup(PASS, new Date(), FAST)
    await expect(readBackup(file, 'sandi-rahasiA')).rejects.toEqual(kind('password'))
    await expect(readBackup(enc('catatan belanja biasa'), PASS)).rejects.toEqual(kind('not-backup'))
    await expect(readBackup(new Uint8Array(), PASS)).rejects.toEqual(kind('not-backup'))
    for (const cut of [10, 40, file.length - 1]) await expect(readBackup(file.slice(0, cut), PASS)).rejects.toEqual(kind('damaged'))
    for (let i = 8; i < file.length; i += 7) {
      const bad = file.slice()
      bad[i] ^= 1
      await expect(readBackup(bad, PASS)).rejects.toBeInstanceOf(BackupError)
    }
    const newer = file.slice()
    newer[8] = 2
    await expect(readBackup(await resign(newer), PASS)).rejects.toEqual(kind('newer'))
  })

  it('siap untuk beberapa bagian dan menolak bagian yang hilang', async () => {
    const parts = [enc('{}'), crypto.getRandomValues(new Uint8Array(5000)), new Uint8Array()]
    const file = await seal(parts, PASS, FAST)
    expect(await open(file, PASS)).toEqual(parts)
    // Buang bagian terakhir (4 + 12 + 16 byte) lalu perbaiki SHA-256: harus tetap ketahuan.
    const cut = new Uint8Array(file.length - 32)
    cut.set(file.slice(0, -64))
    await expect(open(await resign(cut), PASS)).rejects.toEqual(kind('damaged'))
  })

  it('menolak isi yang strukturnya salah', async () => {
    for (const bad of [null, {}, { createdAt: '2027-01-01T00:00:00Z', entries: [{ ...entry('a'), entryDate: '2027-02-30' }] }])
      await expect(readBackup(await seal([enc(JSON.stringify(bad))], PASS, FAST), PASS)).rejects.toEqual(kind('damaged'))
  })
})

describe('penggabungan', () => {
  const later = '2027-01-28T01:00:00.000Z'

  it('memakai versi terbaru dan tidak menghapus yang sudah ada', async () => {
    await db.entries.bulkAdd([entry('hanya-di-hp'), entry('baru-di-hp', { body: 'hp', updatedAt: later }), entry('lama-di-hp', { body: 'hp' })])
    const result = await mergeBackup({
      createdAt: later,
      entries: [entry('baru-di-hp', { body: 'file' }), entry('lama-di-hp', { body: 'file', updatedAt: later }), entry('tambahan')],
    })
    expect(result).toEqual({ added: 1, updated: 1, same: 1 })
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
    await expect(mergeBackup({ createdAt: later, entries: [entry('a', { body: 'ganti', updatedAt: later }), entry('b'), entry('c')] })).rejects.toThrow()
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
