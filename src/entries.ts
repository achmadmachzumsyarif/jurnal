import Dexie from 'dexie'
import { db, type Entry } from './db'

export const TRASH_DAYS = 30
const DAY_MS = 86_400_000

export interface DraftValue {
  entryDate: string
  title: string
  body: string
}

export const isBlank = (v: { title: string; body: string }) => !v.title.trim() && !v.body.trim()

/** Simpan isi Editor. Isi kosong tidak pernah ditulis, jadi tidak menimpa catatan yang ada. */
export async function saveEntry(id: string, value: DraftValue, now = new Date()) {
  if (isBlank(value)) return
  const { entryDate, title, body } = value
  const at = now.toISOString()
  await db.transaction('rw', db.entries, async () => {
    const old = await db.entries.get(id)
    await db.entries.put(
      old
        ? { ...old, entryDate, title, body, updatedAt: at }
        : { id, entryDate, title, body, source: 'editor', tags: [], createdAt: at, updatedAt: at, deletedAt: null },
    )
  })
}

/** Mengembalikan true jika catatan memang dipindahkan. */
export async function trashEntry(id: string, now = new Date()) {
  const at = now.toISOString()
  const changed = await db.entries.update(id, { deletedAt: at, updatedAt: at })
  return changed > 0
}

export async function restoreEntry(id: string, now = new Date()) {
  const changed = await db.entries.update(id, { deletedAt: null, updatedAt: now.toISOString() })
  if (!changed) throw new Error('Catatan sudah tidak ada')
}

/** Hapus permanen catatan yang sudah 30 hari di Sampah. */
export function purgeTrash(now = new Date()) {
  const limit = new Date(now.getTime() - TRASH_DAYS * DAY_MS).toISOString()
  // deletedAt null tidak masuk indeks, jadi catatan aktif tidak pernah tersentuh.
  return db.entries.where('deletedAt').belowOrEqual(limit).delete()
}

export function daysLeft(deletedAt: string, now = new Date()) {
  const ms = Date.parse(deletedAt) + TRASH_DAYS * DAY_MS - now.getTime()
  return Math.min(TRASH_DAYS, Math.max(0, Math.ceil(ms / DAY_MS)))
}

/** Catatan aktif, terbaru dulu. */
export function recentEntries(limit: number) {
  return db.entries
    .orderBy('[entryDate+createdAt]')
    .reverse()
    .filter((e) => !e.deletedAt)
    .limit(limit)
    .toArray()
}

/** Catatan aktif satu tanggal, urut waktu ditulis. */
export function entriesOn(date: string) {
  return db.entries
    .where('[entryDate+createdAt]')
    .between([date, Dexie.minKey], [date, Dexie.maxKey])
    .filter((e) => !e.deletedAt)
    .toArray()
}

export async function trashedEntries() {
  return (await db.entries.where('deletedAt').above('').sortBy('deletedAt')).reverse()
}

/** Judul dan cuplikan untuk daftar. Tanpa judul, baris pertama isi dipakai sebagai judul. */
export function preview(e: Pick<Entry, 'title' | 'body'>) {
  const title = e.title.trim()
  const body = e.body.trim()
  if (title) return { title, text: body }
  const [first, ...rest] = body.split('\n')
  return { title: first.trim(), text: rest.join('\n').trim() }
}

/** Tanggal dalam bulan YYYY-MM yang punya catatan aktif. */
export async function datesWithEntries(month: string) {
  const found = await db.entries
    .where('[entryDate+createdAt]')
    .between([`${month}-01`, Dexie.minKey], [`${month}-31`, Dexie.maxKey])
    .filter((e) => !e.deletedAt)
    .toArray()
  return new Set(found.map((e) => e.entryDate))
}
