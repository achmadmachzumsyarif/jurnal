import 'fake-indexeddb/auto'
import Dexie from 'dexie'
import { beforeEach, expect, it } from 'vitest'
import { db } from '../src/db'
import { Draft } from '../src/draft'
import { purgeTrash, saveEntry, trashEntry } from '../src/entries'
import { addPhoto, monthMarks, photosOf, removePhoto, setCover, undoRemovePhoto } from '../src/photos'

const image = { blob: new Blob(['b']), thumb: new Blob(['t']) }
const on = (entryDate: string, body = '') => ({ entryDate, title: '', body })
const at = (n: number) => new Date(Date.parse('2027-01-10T05:00:00Z') + n * 1000)

beforeEach(async () => {
  for (const t of db.tables) await t.clear()
})

it('pembaruan database dari Tahap 1-2 tidak mengubah catatan lama', async () => {
  const old = new Dexie('jurnal-lama')
  old.version(1).stores({ entries: 'id, [entryDate+createdAt], deletedAt', settings: 'key' })
  const row = { id: 'a', entryDate: '2027-01-01', title: 'T', body: 'B', source: 'editor', tags: [], createdAt: 'c', updatedAt: 'u', deletedAt: null }
  await old.table('entries').add(row)
  await old.table('settings').add({ key: 'lastBackupAt', value: 'x' })
  old.close()
  const next = new Dexie('jurnal-lama')
  for (const v of (db as unknown as { _versions: { _cfg: { version: number; storesSource: Record<string, string> } }[] })._versions)
    next.version(v._cfg.version).stores(v._cfg.storesSource)
  expect(next.verno || 2).toBe(2)
  expect(await next.table('entries').toArray()).toEqual([row])
  expect(await next.table('settings').count()).toBe(1)
  expect(await next.table('photos').count()).toBe(0)
  next.close()
})

it('catatan yang hanya berisi foto tersimpan, dan hilang bersih jika fotonya dihapus', async () => {
  const d = new Draft('a', on('2027-01-10'), false)
  const photo = await addPhoto('a', d.value, image)
  d.markStored()
  expect(await d.finish()).toBe('kept')
  const again = new Draft('a', on('2027-01-10'), true)
  const removed = (await removePhoto(photo.id))!
  expect(await again.finish()).toBe('nothing')
  expect(await db.entries.count()).toBe(0)
  await undoRemovePhoto(removed)
  expect(await db.entries.count()).toBe(1)
  expect(await photosOf(['a'])).toHaveLength(1)
})

it('sampul: pilihan pengguna, lalu foto pertama; ikut pindah saat tanggal diubah', async () => {
  await addPhoto('a', on('2027-01-10', 'x'), image, at(1))
  const second = await addPhoto('a', on('2027-01-10', 'x'), image, at(2))
  const first = (await photosOf(['a']))[0]
  const cover = async (d: string) => (await monthMarks('2027-01')).get(d)?.cover?.id
  expect(await cover('2027-01-10')).toBe(first.id)
  await setCover('2027-01-10', second.id)
  expect(await cover('2027-01-10')).toBe(second.id)
  await removePhoto(second.id)
  expect(await cover('2027-01-10')).toBe(first.id)
  await saveEntry('a', on('2027-01-05', 'x'))
  expect(await cover('2027-01-05')).toBe(first.id)
  expect((await monthMarks('2027-01')).has('2027-01-10')).toBe(false)
})

it('foto di Sampah tidak tampil dan terhapus permanen bersama catatannya', async () => {
  await addPhoto('a', on('2027-01-10', 'x'), image)
  await addPhoto('b', on('2027-01-10', 'x'), image)
  await trashEntry('a', at(0))
  expect((await monthMarks('2027-01')).get('2027-01-10')!.count).toBe(1)
  await purgeTrash(new Date(at(0).getTime() + 31 * 86_400_000))
  expect((await db.photos.toArray()).map((p) => p.entryId)).toEqual(['b'])
})
