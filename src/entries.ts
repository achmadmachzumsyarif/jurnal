import Dexie from 'dexie'
import { db, type Entry } from './db'

export const TRASH_DAYS = 30
const DAY_MS = 86_400_000

export interface DraftValue {
  entryDate: string
  title: string
  body: string
  tags?: string[]
  /** Hanya dipakai saat catatan dibuat. */
  source?: Entry['source']
}

/** Tanpa judul dan isi. Catatan tanpa tulisan tetap disimpan jika punya foto. */
export const isBlank = (v: { title: string; body: string }) => !v.title.trim() && !v.body.trim()

/**
 * Simpan isi Editor. Isi kosong tidak ditulis, jadi tidak menimpa catatan yang ada,
 * kecuali catatannya punya foto. Mengembalikan true jika ditulis.
 */
export async function saveEntry(id: string, value: DraftValue, now = new Date()) {
  return db.transaction('rw', db.entries, db.photos, async () => {
    if (isBlank(value) && !(await db.photos.where('entryId').equals(id).count())) return false
    await putEntry(id, value, now)
    return true
  })
}

/** Dipakai di dalam transaksi. */
export async function putEntry(id: string, { entryDate, title, body, tags, source = 'editor' }: DraftValue, now: Date) {
  const at = now.toISOString()
  const old = await db.entries.get(id)
  const entry: Entry = old
    ? { ...old, entryDate, title, body, tags: tags ?? old.tags, updatedAt: at }
    : { id, entryDate, title, body, source, tags: tags ?? [], createdAt: at, updatedAt: at, deletedAt: null }
  // Urutan hanya berlaku di tanggal asalnya.
  if (old && old.entryDate !== entryDate) delete entry.position
  await db.entries.put(await settleSource(entry))
}

/** Cerita hari ini milik tanggal itu, jika ada. */
export const storyOn = async (date: string) => (await entriesOn(date)).find((e) => e.source === 'lembar')

/** Paling banyak satu Cerita per tanggal: yang datang belakangan menjadi catatan biasa. */
async function settleSource(entry: Entry): Promise<Entry> {
  if (entry.source !== 'lembar' || entry.deletedAt) return entry
  const story = await storyOn(entry.entryDate)
  return story && story.id !== entry.id ? { ...entry, source: 'editor' } : entry
}

/** Mengembalikan true jika catatan memang dipindahkan. */
export async function trashEntry(id: string, now = new Date()) {
  const at = now.toISOString()
  const changed = await db.entries.update(id, { deletedAt: at, updatedAt: at })
  return changed > 0
}

export async function restoreEntry(id: string, now = new Date()) {
  await db.transaction('rw', db.entries, async () => {
    const entry = await db.entries.get(id)
    if (!entry) throw new Error('Catatan sudah tidak ada')
    await db.entries.put(await settleSource({ ...entry, deletedAt: null, updatedAt: now.toISOString() }))
  })
}

/** Hapus permanen catatan yang sudah 30 hari di Sampah, beserta fotonya. */
export function purgeTrash(now = new Date()) {
  const limit = new Date(now.getTime() - TRASH_DAYS * DAY_MS).toISOString()
  // deletedAt null tidak masuk indeks, jadi catatan aktif tidak pernah tersentuh.
  return db.transaction('rw', db.entries, db.photos, async () => {
    const ids = await db.entries.where('deletedAt').belowOrEqual(limit).primaryKeys()
    if (!ids.length) return
    await db.photos.where('entryId').anyOf(ids).delete()
    await db.entries.bulkDelete(ids)
  })
}

export function daysLeft(deletedAt: string, now = new Date()) {
  const ms = Date.parse(deletedAt) + TRASH_DAYS * DAY_MS - now.getTime()
  return Math.min(TRASH_DAYS, Math.max(0, Math.ceil(ms / DAY_MS)))
}

const arranged = (day: Entry[]) => day.some((e) => e.position !== undefined)

/** Urutan satu tanggal dari atas: catatan yang belum diatur di atas, terbaru dulu, lalu menurut aturan pengguna. */
const byPosition = (a: Entry, b: Entry) =>
  (a.position ?? -1) - (b.position ?? -1) || b.createdAt.localeCompare(a.createdAt)

/** Catatan aktif, tanggal terbaru dulu. Dalam satu tanggal: terbaru dulu, atau urutan yang diatur pengguna. */
export async function recentEntries(limit: number) {
  const found = await db.entries
    .orderBy('[entryDate+createdAt]')
    .reverse()
    .filter((e) => !e.deletedAt)
    .limit(limit)
    .toArray()
  // Tanggal terakhir mungkin terpotong, padahal urutannya baru diketahui jika lengkap.
  const last = found.length === limit ? found[limit - 1]?.entryDate : undefined
  const days = new Map<string, Entry[]>()
  for (const e of found) days.set(e.entryDate, [...(days.get(e.entryDate) ?? []), e])
  if (last) days.set(last, await entriesOn(last, true))
  return [...days.values()].flatMap((day) => (arranged(day) ? day.sort(byPosition) : day)).slice(0, limit)
}

/** Catatan aktif satu tanggal: urut waktu ditulis, atau urutan yang diatur pengguna. */
export async function entriesOn(date: string, newestFirst = false) {
  const day = await db.entries
    .where('[entryDate+createdAt]')
    .between([date, Dexie.minKey], [date, Dexie.maxKey])
    .filter((e) => !e.deletedAt)
    .toArray()
  if (arranged(day)) return day.sort(byPosition)
  return newestFirst ? day.reverse() : day
}

/** Pindahkan catatan ke urutan `index` dari atas, di antara catatan tanggal yang sama. */
export function placeEntry(id: string, index: number, now = new Date()) {
  return db.transaction('rw', db.entries, async () => {
    const entry = await db.entries.get(id)
    if (!entry || entry.deletedAt) throw new Error('Catatan sudah tidak ada')
    const day = (await entriesOn(entry.entryDate, true)).filter((e) => e.id !== id)
    day.splice(index, 0, entry)
    const updatedAt = now.toISOString()
    await db.entries.bulkPut(day.flatMap((e, position) => (e.position === position ? [] : [{ ...e, position, updatedAt }])))
  })
}

export async function trashedEntries() {
  return (await db.entries.where('deletedAt').above('').sortBy('deletedAt')).reverse()
}

/** Judul dan cuplikan untuk daftar. Tanpa judul, baris pertama isi dipakai sebagai judul. */
export function preview(e: Pick<Entry, 'title' | 'body'> & Partial<Pick<Entry, 'source'>>) {
  const title = e.title.trim()
  const body = e.body.trim()
  if (title) return { title, text: body }
  if (e.source === 'lembar') return { title: 'Cerita hari ini', text: body }
  if (!body) return { title: 'Foto', text: '' }
  const [first, ...rest] = body.split('\n')
  return { title: first.trim(), text: rest.join('\n').trim() }
}

/** Semua catatan aktif, terbaru dulu. */
export const allActive = () => recentEntries(Infinity)
