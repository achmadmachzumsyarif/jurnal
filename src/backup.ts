import { isDate } from './date'
import { db, type DayCover, type Entry, type Habit, type Photo, type Sheet, type SheetItem } from './db'
import { entriesOn } from './entries'
import { MAX_JOY } from './sheets'

/*
 * Format file cadangan (semua angka big-endian):
 *
 *   kepala  "JURNALBK" (8) | versi (1) | iterasi PBKDF2 (4) | salt (16)
 *   bagian  panjang (4) | iv (12) | isi terenkripsi AES-GCM         diulang
 *   ekor    SHA-256 (32)
 *
 * Bagian pertama berisi JSON. Bagian berikutnya berkas foto: foto lalu thumbnail, bergantian.
 * Kepala, nomor urut, dan tanda "bagian terakhir" ikut diautentikasi, sehingga bagian
 * yang hilang atau tertukar pasti ketahuan. SHA-256 di ekor membedakan file rusak dari
 * kata sandi salah; kerahasiaan dan keaslian tetap dijamin AES-GCM.
 *
 * Versi 1 (Tahap 2): tanpa foto, ekor = SHA-256 semua byte sebelumnya.
 * Versi 2 (Tahap 3): ekor = SHA-256 dari gabungan SHA-256 kepala dan setiap bagian,
 * sehingga file besar bisa diolah sebagian demi sebagian.
 * Versi 3 (Tahap 4): sama dengan versi 2, JSON ditambah Lembar dan kebiasaan.
 */
type Bytes = Uint8Array<ArrayBuffer>

const MAGIC = new TextEncoder().encode('JURNALBK')
const VERSION = 3
const ITERATIONS = 600_000
const MAX_ITERATIONS = 10_000_000
const SALT = 16
const IV = 12
const HASH = 32
const HEADER = MAGIC.length + 1 + 4 + SALT

export const MIN_PASSWORD = 8

export class BackupError extends Error {
  constructor(readonly kind: 'not-backup' | 'damaged' | 'newer' | 'password') {
    super(kind)
  }
}

export interface BackupData {
  createdAt: string
  entries: Entry[]
  photos: Photo[]
  covers: DayCover[]
  sheets: Sheet[]
  habits: Habit[]
}

async function deriveKey(password: string, salt: Bytes, iterations: number) {
  // NFC: huruf yang sama menghasilkan kunci yang sama walaupun papan ketiknya berbeda.
  const raw = new TextEncoder().encode(password.normalize('NFC'))
  const base = await crypto.subtle.importKey('raw', raw, 'PBKDF2', false, ['deriveKey'])
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  )
}

function concat(parts: Uint8Array[]): Bytes {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0))
  let at = 0
  for (const p of parts) {
    out.set(p, at)
    at += p.length
  }
  return out
}

function u32(n: number) {
  const b = new Uint8Array(4)
  new DataView(b.buffer).setUint32(0, n)
  return b
}

const aad = (header: Bytes, index: number, last: boolean) => concat([header, u32(index), new Uint8Array([last ? 1 : 0])])
const sha256 = async (data: Bytes) => new Uint8Array(await crypto.subtle.digest('SHA-256', data))

const read = async (file: Blob, from: number, to?: number) => new Uint8Array(await file.slice(from, to).arrayBuffer())

/** Enkripsi bagian-bagian menjadi satu file. */
export async function seal(parts: Blob[], password: string, iterations = ITERATIONS): Promise<Blob> {
  const salt = crypto.getRandomValues(new Uint8Array(SALT))
  const header = concat([MAGIC, new Uint8Array([VERSION]), u32(iterations), salt])
  const key = await deriveKey(password, salt, iterations)
  const out: BlobPart[] = [header]
  const hashes = [await sha256(header)]
  for (const [i, part] of parts.entries()) {
    const iv = crypto.getRandomValues(new Uint8Array(IV))
    const additionalData = aad(header, i, i === parts.length - 1)
    const sealed = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData }, key, await part.arrayBuffer()))
    const chunk = concat([u32(sealed.length), iv, sealed])
    hashes.push(await sha256(chunk))
    out.push(new Blob([chunk])) // Blob, bukan array, supaya browser boleh menaruhnya di luar memori.
  }
  return new Blob([...out, await sha256(concat(hashes))])
}

/** Batas setiap bagian: [awal, akhir]. */
async function chunks(file: Blob) {
  const end = file.size - HASH
  const list: [number, number][] = []
  for (let at = HEADER; at < end; ) {
    if (at + 4 + IV > end) throw new BackupError('damaged')
    const next = at + 4 + IV + new DataView((await read(file, at, at + 4)).buffer).getUint32(0)
    if (next > end) throw new BackupError('damaged')
    list.push([at, next])
    at = next
  }
  if (!list.length) throw new BackupError('damaged')
  return list
}

/** SHA-256 yang seharusnya ada di ekor file. */
export async function expectedHash(file: Blob, version: number) {
  if (version === 1) return sha256(await read(file, 0, file.size - HASH))
  const hashes = [await sha256(await read(file, 0, HEADER))]
  for (const [from, to] of await chunks(file)) hashes.push(await sha256(await read(file, from, to)))
  return sha256(concat(hashes))
}

/** Periksa keutuhan file sebelum meminta kata sandi. */
export async function checkFile(file: Blob) {
  const header = await read(file, 0, HEADER)
  if (header.length < MAGIC.length || MAGIC.some((b, i) => header[i] !== b)) throw new BackupError('not-backup')
  if (file.size < HEADER + HASH) throw new BackupError('damaged')
  const version = header[MAGIC.length]
  if (version > VERSION) throw new BackupError('newer')
  if (version < 1) throw new BackupError('damaged')
  const hash = await expectedHash(file, version)
  const tail = await read(file, file.size - HASH)
  if (hash.some((b, i) => tail[i] !== b)) throw new BackupError('damaged')
}

export async function open(file: Blob, password: string): Promise<Blob[]> {
  await checkFile(file)
  const header = await read(file, 0, HEADER)
  const iterations = new DataView(header.buffer).getUint32(MAGIC.length + 1)
  if (iterations < 1 || iterations > MAX_ITERATIONS) throw new BackupError('damaged')
  const key = await deriveKey(password, header.slice(-SALT), iterations)
  const list = await chunks(file)
  const parts: Blob[] = []
  for (const [i, [from, to]] of list.entries()) {
    const chunk = await read(file, from, to)
    const params = { name: 'AES-GCM', iv: chunk.slice(4, 4 + IV), additionalData: aad(header, i, i === list.length - 1) }
    try {
      parts.push(new Blob([await crypto.subtle.decrypt(params, key, chunk.slice(4 + IV))]))
    } catch {
      // Bagian pertama menguji kata sandi; kegagalan sesudahnya berarti isi file bermasalah.
      throw new BackupError(i ? 'damaged' : 'password')
    }
  }
  return parts
}

export async function createBackup(password: string, now = new Date(), iterations?: number) {
  const { entries, photos, covers, sheets, habits } = await db.transaction('r', [db.entries, db.photos, db.dayCovers, db.sheets, db.habitList], async () => ({
    entries: await db.entries.toArray(),
    photos: await db.photos.toArray(),
    covers: await db.dayCovers.toArray(),
    sheets: await db.sheets.toArray(),
    habits: await db.habitList.toArray(),
  }))
  const data = {
    createdAt: now.toISOString(),
    entries,
    photos: photos.map(({ id, entryId, createdAt }) => ({ id, entryId, createdAt })),
    covers,
    sheets,
    habits,
  }
  return seal([new Blob([JSON.stringify(data)]), ...photos.flatMap((p) => [p.blob, p.thumb])], password, iterations)
}

const isTime = (v: unknown): v is string => typeof v === 'string' && !Number.isNaN(Date.parse(v))

function toEntry(raw: unknown): Entry {
  const e = raw as Entry
  const valid =
    !!e && typeof e === 'object' &&
    typeof e.id === 'string' && !!e.id &&
    isDate(e.entryDate) &&
    typeof e.title === 'string' && typeof e.body === 'string' &&
    (e.source === 'editor' || e.source === 'lembar') &&
    Array.isArray(e.tags) && e.tags.every((t) => typeof t === 'string') &&
    isTime(e.createdAt) && isTime(e.updatedAt) &&
    (e.deletedAt === null || isTime(e.deletedAt))
  if (!valid) throw new BackupError('damaged')
  const { id, entryDate, title, body, source, tags, createdAt, updatedAt, deletedAt } = e
  return { id, entryDate, title, body, source, tags, createdAt, updatedAt, deletedAt }
}

const isText = (v: unknown): v is string => typeof v === 'string'
const isBool = (v: unknown): v is boolean => typeof v === 'boolean'

function toSheet(raw: unknown): Sheet {
  const s = raw as Sheet
  const list = <T extends SheetItem>(items: T[], valid: (x: T) => boolean = () => true) =>
    isList(items) && (items as T[]).every((x) => isText(x.id) && isText(x.text) && valid(x))
  const valid =
    isDate(s.date) && isTime(s.updatedAt) &&
    list(s.carry) && list(s.tomorrow) &&
    list(s.dump, (d) => d.taskId === null || isText(d.taskId)) &&
    list(s.tasks, (t) => isBool(t.done) && (t.when === null || isText(t.when))) &&
    (s.joy === null || (Number.isInteger(s.joy) && s.joy >= 0 && s.joy <= MAX_JOY)) &&
    isList(s.habits) && s.habits.every((h) => isText(h.id) && isText(h.name) && isBool(h.done))
  if (!valid) throw new BackupError('damaged')
  const { date, carry, dump, tasks, tomorrow, joy, habits, updatedAt } = s
  return { date, carry, dump, tasks, tomorrow, joy, habits, updatedAt }
}

function toHabit(raw: unknown): Habit {
  const { id, name, order, active } = raw as Habit
  if (!isText(id) || !id || !isText(name) || typeof order !== 'number' || !isBool(active)) throw new BackupError('damaged')
  return { id, name, order, active }
}

const isList = (v: unknown): v is Record<string, unknown>[] => Array.isArray(v) && v.every((x) => x && typeof x === 'object')

export async function readBackup(file: Blob, password: string): Promise<BackupData> {
  const [json, ...files] = await open(file, password)
  let data: Record<string, unknown>
  try {
    data = JSON.parse(await json.text())
  } catch {
    throw new BackupError('damaged')
  }
  if (!data || !isTime(data.createdAt) || !isList(data.entries)) throw new BackupError('damaged')
  // Versi 1 tidak punya foto; versi 2 tidak punya Lembar.
  const { photos = [], covers = [], sheets = [], habits = [] } = data
  if (!isList(photos) || !isList(covers) || !isList(sheets) || !isList(habits) || files.length !== photos.length * 2) throw new BackupError('damaged')
  return {
    createdAt: data.createdAt,
    entries: data.entries.map(toEntry),
    photos: photos.map(({ id, entryId, createdAt }, i) => {
      if (typeof id !== 'string' || !id || typeof entryId !== 'string' || !isTime(createdAt)) throw new BackupError('damaged')
      const jpeg = (b: Blob) => b.slice(0, b.size, 'image/jpeg')
      return { id, entryId, createdAt, blob: jpeg(files[i * 2]), thumb: jpeg(files[i * 2 + 1]) }
    }),
    covers: covers.map(({ entryDate, photoId }) => {
      if (!isDate(entryDate as string) || typeof photoId !== 'string') throw new BackupError('damaged')
      return { entryDate: entryDate as string, photoId }
    }),
    sheets: sheets.map(toSheet),
    habits: habits.map(toHabit),
  }
}

/** Gabungkan dalam satu transaksi: berhasil seluruhnya atau tidak mengubah apa pun. */
export async function mergeBackup(data: BackupData) {
  return db.transaction('rw', [db.entries, db.photos, db.dayCovers, db.sheets, db.habitList], async () => {
    const current = await db.entries.bulkGet(data.entries.map((e) => e.id))
    const changed = data.entries.filter((e, i) => {
      const old = current[i]
      return !old || Date.parse(e.updatedAt) > Date.parse(old.updatedAt)
    })
    await db.entries.bulkPut(changed)
    const added = data.entries.filter((_, i) => !current[i]).length

    // Foto tidak punya Sampah, jadi cadangan satu-satunya jalan kembali: semua yang belum ada ditambahkan.
    const known = new Set(data.entries.map((e) => e.id))
    const have = await db.photos.bulkGet(data.photos.map((p) => p.id))
    const photos = data.photos.filter((p, i) => !have[i] && known.has(p.entryId))
    await db.photos.bulkAdd(photos)
    const chosen = await db.dayCovers.bulkGet(data.covers.map((c) => c.entryDate))
    await db.dayCovers.bulkAdd(data.covers.filter((_, i) => !chosen[i]))

    await keepOneStory(changed)

    const oldSheets = await db.sheets.bulkGet(data.sheets.map((s) => s.date))
    const sheets = data.sheets.filter((s, i) => !oldSheets[i] || Date.parse(s.updatedAt) > Date.parse(oldSheets[i].updatedAt))
    await db.sheets.bulkPut(sheets)
    const habits = await db.habitList.toArray()
    await db.habitList.bulkAdd(
      data.habits.filter((h) => !habits.some((x) => x.id === h.id || (x.active && h.active && x.name === h.name))),
    )

    return {
      added,
      updated: changed.length - added,
      same: data.entries.length - changed.length,
      photos: photos.length,
      sheets: sheets.length,
    }
  })
}

/** Jika HP dan cadangan punya Cerita berbeda di tanggal yang sama, yang terbaru tetap Cerita; lainnya jadi catatan biasa. */
async function keepOneStory(changed: Entry[]) {
  for (const date of new Set(changed.filter((e) => e.source === 'lembar' && !e.deletedAt).map((e) => e.entryDate))) {
    const stories = (await entriesOn(date)).filter((e) => e.source === 'lembar')
    stories.sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt))
    for (const e of stories.slice(1)) await db.entries.update(e.id, { source: 'editor' })
  }
}
