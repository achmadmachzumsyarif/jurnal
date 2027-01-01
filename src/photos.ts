import Dexie from 'dexie'
import { sealPhoto } from './cipher'
import { db, type Entry, type Photo } from './db'
import { putEntry, type DraftValue } from './entries'
import { sheetFilled } from './sheets'

const byTime = (a: Photo, b: Photo) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id)

/** Simpan foto beserta catatannya dalam satu transaksi, sehingga tidak ada foto tanpa pemilik. */
export async function addPhoto(entryId: string, value: DraftValue, image: Pick<Photo, 'blob' | 'thumb'>, now = new Date()) {
  const photo = await sealPhoto<Photo>({ id: crypto.randomUUID(), entryId, ...image, createdAt: now.toISOString() })
  await db.transaction('rw', db.entries, db.photos, async () => {
    await putEntry(entryId, value, now)
    await db.photos.add(photo)
  })
  return photo
}

/** Hapus foto. Hasilnya dipakai untuk mengurungkan. */
export async function removePhoto(id: string) {
  return db.transaction('rw', db.entries, db.photos, async () => {
    const photo = await db.photos.get(id)
    if (!photo) return null
    const entry = await db.entries.get(photo.entryId)
    await db.photos.delete(id)
    await db.entries.update(photo.entryId, { updatedAt: new Date().toISOString() })
    return { photo, entry }
  })
}

export async function undoRemovePhoto({ photo, entry }: { photo: Photo; entry?: Entry }) {
  await db.transaction('rw', db.entries, db.photos, async () => {
    // Catatan yang hanya berisi foto ini mungkin sudah ikut hilang saat Editor ditutup.
    if (entry && !(await db.entries.get(entry.id))) await db.entries.put(entry)
    await db.photos.put(photo)
  })
}

export const photosOf = async (entryIds: string[]) => (await db.photos.where('entryId').anyOf(entryIds).toArray()).sort(byTime)

/** Foto pertama setiap catatan, untuk daftar. */
export async function firstPhotos(entryIds: string[]) {
  const first = new Map<string, Photo>()
  for (const p of await photosOf(entryIds)) if (!first.has(p.entryId)) first.set(p.entryId, p)
  return first
}

export const setCover = (entryDate: string, photoId: string) => db.dayCovers.put({ entryDate, photoId })

/** Pilihan pengguna jika fotonya masih ada di tanggal itu; selain itu foto pertama. `photos` sudah terurut. */
export function pickCover(photos: Photo[], chosen?: string) {
  return photos.find((p) => p.id === chosen) ?? photos[0]
}

export interface DayMark {
  cover?: Photo
  count: number
}

/** Tanggal dalam bulan YYYY-MM yang punya catatan aktif atau Lembar, beserta sampul dan jumlah fotonya. */
export async function monthMarks(month: string) {
  const entries = await db.entries
    .where('[entryDate+createdAt]')
    .between([`${month}-01`, Dexie.minKey], [`${month}-31`, Dexie.maxKey])
    .filter((e) => !e.deletedAt)
    .toArray()
  const dateOf = new Map(entries.map((e) => [e.id, e.entryDate]))
  const byDate = new Map<string, Photo[]>(entries.map((e) => [e.entryDate, []]))
  for (const p of await photosOf([...dateOf.keys()])) byDate.get(dateOf.get(p.entryId)!)!.push(p)
  const chosen = new Map((await db.dayCovers.bulkGet([...byDate.keys()])).flatMap((c) => (c ? [[c.entryDate, c.photoId]] : [])))
  const marks = new Map<string, DayMark>(
    [...byDate].map(([date, photos]) => [date, { cover: pickCover(photos, chosen.get(date)), count: photos.length }]),
  )
  const sheets = await db.sheets.where('date').between(`${month}-01`, `${month}-31`, true, true).toArray()
  for (const s of sheets) if (sheetFilled(s) && !marks.has(s.date)) marks.set(s.date, { count: 0 })
  return marks
}
