import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../src/db'
import { Draft } from '../src/draft'
import { monthMarks } from '../src/photos'
import {
  daysLeft, entriesOn, placeEntry, preview, purgeTrash, recentEntries, restoreEntry, saveEntry, trashedEntries, trashEntry,
} from '../src/entries'

const value = (body: string, entryDate = '2027-01-27', title = '') => ({ entryDate, title, body })
const t0 = new Date('2027-01-27T05:00:00Z')
const days = (n: number) => new Date(t0.getTime() + n * 86_400_000)

beforeEach(async () => void (await db.entries.clear()))

describe('entries', () => {
  it('tidak menyimpan isi kosong dan tidak menimpa dengan kosong', async () => {
    await saveEntry('a', value('  \n'))
    expect(await db.entries.count()).toBe(0)
    await saveEntry('a', value('isi'))
    await saveEntry('a', value(''))
    expect((await db.entries.get('a'))!.body).toBe('isi')
  })

  it('mengubah tanpa mengganti waktu dibuat', async () => {
    await saveEntry('a', value('satu'), t0)
    await saveEntry('a', value('dua', '2027-01-20'), days(1))
    expect(await db.entries.get('a')).toMatchObject({
      body: 'dua', entryDate: '2027-01-20', createdAt: t0.toISOString(), updatedAt: days(1).toISOString(),
    })
  })

  it('mengurutkan, membatasi, dan menyembunyikan isi Sampah', async () => {
    await saveEntry('lama', value('x', '2027-01-20'), days(3))
    await saveEntry('pagi', value('x'), t0)
    await saveEntry('sore', value('x'), days(0.3))
    await saveEntry('buang', value('x'), days(0.4))
    await trashEntry('buang')
    expect((await recentEntries(10)).map((e) => e.id)).toEqual(['sore', 'pagi', 'lama'])
    expect((await recentEntries(1)).map((e) => e.id)).toEqual(['sore'])
    expect((await entriesOn('2027-01-27')).map((e) => e.id)).toEqual(['pagi', 'sore'])
    expect((await trashedEntries()).map((e) => e.id)).toEqual(['buang'])
    await restoreEntry('buang')
    expect(await entriesOn('2027-01-27')).toHaveLength(3)
  })

  it('menandai tanggal yang punya catatan aktif di bulan itu saja', async () => {
    for (const d of ['2027-01-01', '2027-01-31', '2026-12-31', '2027-02-01']) await saveEntry(d, value('x', d))
    await saveEntry('buang', value('x', '2027-01-15'))
    await trashEntry('buang')
    expect([...(await monthMarks('2027-01')).keys()]).toEqual(['2027-01-01', '2027-01-31'])
  })

  it('menghapus permanen hanya setelah 30 hari, tanpa menyentuh catatan aktif', async () => {
    await saveEntry('aktif', value('x'), days(-400))
    await saveEntry('buang', value('x'), t0)
    await trashEntry('buang', t0)
    expect(daysLeft(t0.toISOString(), t0)).toBe(30)
    expect(daysLeft(t0.toISOString(), days(29.5))).toBe(1)
    await purgeTrash(days(29.99))
    expect(await db.entries.count()).toBe(2)
    await purgeTrash(days(30))
    expect((await db.entries.toArray()).map((e) => e.id)).toEqual(['aktif'])
  })

  it('memakai baris pertama sebagai judul jika judul kosong', () => {
    expect(preview({ title: '', body: 'Baris satu\nBaris dua' })).toEqual({ title: 'Baris satu', text: 'Baris dua' })
    expect(preview({ title: 'Judul', body: 'Isi' })).toEqual({ title: 'Judul', text: 'Isi' })
  })
})

describe('Draft', () => {
  it('tidak menyimpan catatan kosong', async () => {
    expect(await new Draft('a', value(''), false).finish()).toBe('nothing')
    expect(await db.entries.count()).toBe(0)
  })

  it('menyimpan ketikan yang masuk saat penyimpanan sebelumnya berjalan', async () => {
    const d = new Draft('a', value(''), false)
    d.change({ body: 'sa' })
    const first = d.flush()
    await Promise.resolve() // penulisan 'sa' sudah mulai
    d.change({ body: 'satu' })
    await first
    expect((await db.entries.get('a'))!.body).toBe('sa')
    expect(d.status).toBe('saving')
    expect(await d.finish()).toBe('kept')
    expect((await db.entries.get('a'))!.body).toBe('satu')
  })

  it('memasukkan catatan yang dikosongkan ke Sampah dengan isi terlengkapnya', async () => {
    await saveEntry('a', value('tulisan panjang'))
    const d = new Draft('a', value('tulisan panjang'), true)
    d.change({ body: 'tul' })
    await d.flush()
    d.change({ body: '' })
    expect(d.emptied).toBe(true)
    expect(await d.finish()).toBe('trashed')
    expect(await db.entries.get('a')).toMatchObject({ body: 'tulisan panjang', deletedAt: expect.any(String) })
  })

  it('melaporkan gagal dan bisa dicoba lagi tanpa kehilangan isi', async () => {
    const put = vi.spyOn(db.entries, 'put').mockRejectedValueOnce(new Error('penuh'))
    const d = new Draft('a', value(''), false)
    d.change({ body: 'penting' })
    expect(await d.finish()).toBe('error')
    expect(d.status).toBe('error')
    put.mockRestore()
    expect(await d.finish()).toBe('kept')
    expect((await db.entries.get('a'))!.body).toBe('penting')
  })
})

describe('urutan hasil seretan', () => {
  const ids = (list: { id: string }[]) => list.map((e) => e.id).join('')
  const fill = async () => {
    for (const [i, id] of ['a', 'b', 'c'].entries()) await saveEntry(id, value(id), days(i / 10))
    await saveEntry('z', value('z', '2027-01-26'), t0)
  }

  it('sama di Beranda dan di halaman tanggalnya, hanya untuk tanggal itu', async () => {
    await fill()
    expect(ids(await recentEntries(9))).toBe('cbaz')
    expect(ids(await entriesOn('2027-01-27'))).toBe('abc')
    await placeEntry('a', 0)
    expect(ids(await recentEntries(9))).toBe('acbz')
    expect(ids(await entriesOn('2027-01-27'))).toBe('acb')
    await placeEntry('a', 2)
    expect(ids(await recentEntries(9))).toBe('cbaz')
    // Daftar yang terpotong di tengah tanggal tetap memakai urutan lengkap.
    await placeEntry('a', 1)
    for (const n of [1, 2, 3, 4]) expect(ids(await recentEntries(n))).toBe('cabz'.slice(0, n))
    expect((await db.entries.get('z'))!.position).toBeUndefined()
  })

  it('bertahan saat diubah, dihapus, dan dipulihkan; catatan baru muncul di atas', async () => {
    await fill()
    await placeEntry('a', 0)
    await saveEntry('a', value('diubah'))
    await trashEntry('c')
    expect(ids(await entriesOn('2027-01-27'))).toBe('ab')
    await restoreEntry('c')
    await saveEntry('d', value('d'), days(1))
    expect(ids(await recentEntries(9))).toBe('dacbz')
    await saveEntry('a', value('a', '2027-01-26'))
    expect((await db.entries.get('a'))!.position).toBeUndefined()
    await expect(placeEntry('hilang', 0)).rejects.toThrow()
  })
})
