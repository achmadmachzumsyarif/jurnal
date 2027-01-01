import 'fake-indexeddb/auto'
import { beforeEach, expect, it } from 'vitest'
import { dropKey, LockedError, openPhoto } from '../src/cipher'
import { db } from '../src/db'
import { allActive, recentEntries, saveEntry, trashEntry, trashedEntries } from '../src/entries'
import { addPhoto, photosOf } from '../src/photos'
import { backupIsFresh, setSetting } from '../src/settings'
import { activeHabits, addHabit, addTask, editSheet, loadSheet, toggleHabit } from '../src/sheets'
import { changePassword, disableVault, enableVault, finishSealing, getVault, unlockVault, WrongPassword } from '../src/vault'

const FAST = 1000
const on = (body: string, entryDate = '2027-01-10') => ({ entryDate, title: 'RAHASIA judul', body, tags: ['RAHASIA-tag'] })
const image = () => ({ blob: new Blob(['RAHASIA besar']), thumb: new Blob(['RAHASIA kecil']) })

/** Isi IndexedDB apa adanya, tanpa lapisan enkripsi. */
async function raw() {
  const idb = db.backendDB()
  const out: Record<string, Record<string, unknown>[]> = {}
  for (const name of idb.objectStoreNames)
    out[name] = await new Promise((ok) => {
      const r = idb.transaction(name).objectStore(name).getAll()
      r.onsuccess = () => ok(r.result)
    })
  return out
}
async function readable() {
  const all = await raw()
  const decode = (v: unknown): unknown =>
    v instanceof Uint8Array ? new TextDecoder('latin1').decode(v) : Array.isArray(v) ? v.map(decode) : v && typeof v === 'object' ? Object.values(v).map(decode) : v
  const photos = await Promise.all(all.photos.flatMap((p) => [(p.blob as Blob).text(), (p.thumb as Blob).text()]))
  return JSON.stringify([decode({ ...all, photos: [] }), photos])
}
const everything = async () => ({
  entries: await db.entries.toArray(), sheets: await db.sheets.toArray(), habits: await db.habitList.toArray(),
  photos: await Promise.all((await db.photos.toArray()).map(async (p) => [p.id, await (await openPhoto(p, 'blob')).text(), await (await openPhoto(p, 'thumb')).text()])),
})

async function fill() {
  await saveEntry('a', on('RAHASIA isi'))
  await saveEntry('b', on('RAHASIA sampah'))
  await trashEntry('b')
  await addPhoto('a', on('RAHASIA isi'), image())
  await addHabit('RAHASIA kebiasaan', '2027-01-10')
  await editSheet('2027-01-10', addTask('RAHASIA tugas'))
}

beforeEach(async () => {
  dropKey('off')
  for (const t of db.tables) await t.clear()
})

it('tidak ada isi jurnal yang terbaca di IndexedDB, dan semuanya kembali sama', async () => {
  await fill()
  expect(await readable()).toContain('RAHASIA')
  const before = await everything()
  await enableVault('sandi-satu', undefined, FAST)
  expect(await readable()).not.toMatch(/RAHASIA|lembar|editor/)
  expect(await everything()).toEqual(before)
  const all = await raw()
  expect(Object.keys(all.entries[0]).sort()).toEqual(['box', 'createdAt', 'deletedAt', 'entryDate', 'id', 'updatedAt'])
  expect(Object.keys(all.sheets[0]).sort()).toEqual(['box', 'date', 'updatedAt'])
  expect(Object.keys(all.habitList[0]).sort()).toEqual(['box', 'id'])

  // Tulisan, foto, dan perubahan baru juga terenkripsi.
  await saveEntry('c', on('RAHASIA baru', '2027-01-11'))
  await addPhoto('c', on('RAHASIA baru', '2027-01-11'), image())
  await editSheet('2027-01-10', toggleHabit((await activeHabits())[0].id))
  await trashEntry('c')
  expect(await readable()).not.toContain('RAHASIA')
  expect((await trashedEntries()).map((e) => e.body)).toEqual(['RAHASIA baru', 'RAHASIA sampah'])

  const sealed = await everything()
  await disableVault('sandi-satu')
  expect(await everything()).toEqual(sealed)
  expect(await readable()).toContain('RAHASIA baru')
  expect(await getVault()).toBeUndefined()
  expect((await db.photos.toArray()).some((p) => p.sealed)).toBe(false)
})

it('saat terkunci tidak bisa dibaca atau ditulis, dan kata sandi salah ditolak', async () => {
  await fill()
  await enableVault('sandi-satu', undefined, FAST)
  dropKey('locked')
  await expect(allActive()).rejects.toThrow(LockedError)
  await expect(loadSheet('2027-01-10')).rejects.toThrow(LockedError)
  await expect(db.entries.get('a')).rejects.toThrow(LockedError)
  await expect(openPhoto((await photosOf(['a']))[0], 'thumb')).rejects.toThrow(LockedError)
  await expect(saveEntry('z', on('x'))).rejects.toThrow(LockedError)
  expect(await db.entries.count()).toBe(2)
  for (const wrong of ['', 'sandi-sat', 'Sandi-satu', 'sandi-satu ']) await expect(unlockVault(wrong)).rejects.toThrow(WrongPassword)
  await expect(disableVault('salah-salah')).rejects.toThrow(WrongPassword)
  await unlockVault('sandi-satu')
  expect((await recentEntries(5)).map((e) => e.body)).toEqual(['RAHASIA isi'])
})

it('mengganti kata sandi tidak menulis ulang isi', async () => {
  await fill()
  await enableVault('sandi-satu', undefined, FAST)
  const { entries } = await raw()
  await expect(changePassword('salah', 'sandi-dua', FAST)).rejects.toThrow(WrongPassword)
  await changePassword('sandi-satu', 'sandi-dua', FAST)
  expect((await raw()).entries).toEqual(entries)
  dropKey('locked')
  await expect(unlockVault('sandi-satu')).rejects.toThrow(WrongPassword)
  await unlockVault('sandi-dua')
  expect((await allActive())[0].body).toBe('RAHASIA isi')
})

it('gagal di tengah jalan: teks tidak berubah dan kunci tidak terpasang', async () => {
  await fill()
  const before = await everything()
  const put = db.settings.put
  db.settings.put = (() => { throw new Error('penuh') }) as never
  await expect(enableVault('sandi-satu', undefined, FAST)).rejects.toThrow('penuh')
  db.settings.put = put
  expect(await everything()).toEqual(before)
  expect((await raw()).entries[0]).toHaveProperty('body')
  await saveEntry('a', on('masih bisa menulis'))
  expect((await db.entries.get('a'))!.body).toBe('masih bisa menulis')
})

it('enkripsi foto yang terputus dilanjutkan setelah dibuka lagi', async () => {
  await fill()
  for (let i = 0; i < 3; i++) await addPhoto('a', on('RAHASIA isi'), image())
  const before = await everything()
  await expect(enableVault('sandi-satu', (done) => { if (done === 2) dropKey('locked') }, FAST)).rejects.toThrow(LockedError)
  expect((await db.photos.toArray()).filter((p) => p.sealed)).toHaveLength(2)
  // Baris yang sempat ditulis tanpa enkripsi juga disapu.
  dropKey('off')
  await saveEntry('x', on('RAHASIA susulan'))
  dropKey('locked')
  await unlockVault('sandi-satu')
  await finishSealing()
  expect(await readable()).not.toContain('RAHASIA')
  const after = await everything()
  expect(after.photos).toEqual(before.photos)
  expect(after.entries.find((e) => e.id === 'x')!.body).toBe('RAHASIA susulan')
})

it('isi yang dipindah ke catatan lain ditolak', async () => {
  await fill()
  await enableVault('sandi-satu', undefined, FAST)
  const idb = db.backendDB()
  const { entries } = await raw()
  const store = idb.transaction('entries', 'readwrite').objectStore('entries')
  await new Promise((ok) => (store.put({ ...entries[0], box: entries[1].box }).onsuccess = ok))
  await expect(db.entries.get(entries[0].id as string)).rejects.toThrow()
})

it('membuka 1.000 catatan terenkripsi tetap cepat', async () => {
  await db.entries.bulkAdd(Array.from({ length: 1000 }, (_, i) => ({
    id: `e${i}`, entryDate: '2027-01-10', title: 't', body: 'isi panjang '.repeat(80), source: 'editor' as const, tags: [], createdAt: '2027', updatedAt: '2027', deletedAt: null,
  })))
  await enableVault('sandi-satu', undefined, FAST)
  const start = performance.now()
  expect(await allActive()).toHaveLength(1000)
  const ms = performance.now() - start
  console.log(`membuka 1.000 catatan: ${Math.round(ms)} ms`)
  expect(ms).toBeLessThan(1500)
})

it('kunci menuntut cadangan yang lebih baru dari perubahan terakhir', async () => {
  const now = new Date('2027-01-10T05:00:00Z')
  const min = (n: number) => new Date(now.getTime() + n * 60_000)
  expect(await backupIsFresh(now)).toBe('empty')
  await saveEntry('a', on('x'), now)
  expect(await backupIsFresh(min(2))).toBe(false)
  await setSetting('lastBackupAt', min(1).toISOString())
  expect(await backupIsFresh(min(2))).toBe(true)
  expect(await backupIsFresh(min(90))).toBe(false)
  await saveEntry('a', on('y'), min(2))
  expect(await backupIsFresh(min(3))).toBe(false)
})
