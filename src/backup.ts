import { isDate } from './date'
import { db, type Entry } from './db'

/*
 * Format file cadangan, versi 1 (semua angka big-endian):
 *
 *   kepala  "JURNALBK" (8) | versi (1) | iterasi PBKDF2 (4) | salt (16)
 *   bagian  panjang (4) | iv (12) | isi terenkripsi AES-GCM         diulang
 *   ekor    SHA-256 dari semua byte sebelumnya (32)
 *
 * Bagian pertama berisi JSON. Bagian berikutnya berkas biner (foto, mulai Tahap 3).
 * Kepala, nomor urut, dan tanda "bagian terakhir" ikut diautentikasi, sehingga bagian
 * yang hilang atau tertukar pasti ketahuan. SHA-256 di ekor membedakan file rusak dari
 * kata sandi salah; kerahasiaan dan keaslian tetap dijamin AES-GCM.
 */
type Bytes = Uint8Array<ArrayBuffer>

const MAGIC = new TextEncoder().encode('JURNALBK')
const VERSION = 1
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

/** Enkripsi bagian-bagian menjadi satu file. */
export async function seal(parts: Bytes[], password: string, iterations = ITERATIONS): Promise<Bytes> {
  const salt = crypto.getRandomValues(new Uint8Array(SALT))
  const header = concat([MAGIC, new Uint8Array([VERSION]), u32(iterations), salt])
  const key = await deriveKey(password, salt, iterations)
  const out: Uint8Array[] = [header]
  for (const [i, part] of parts.entries()) {
    const iv = crypto.getRandomValues(new Uint8Array(IV))
    const additionalData = aad(header, i, i === parts.length - 1)
    const sealed = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData }, key, part))
    out.push(u32(sealed.length), iv, sealed)
  }
  const body = concat(out)
  return concat([body, await sha256(body)])
}

/** Periksa keutuhan file sebelum meminta kata sandi. */
export async function checkFile(file: Bytes) {
  if (file.length < MAGIC.length || MAGIC.some((b, i) => file[i] !== b)) throw new BackupError('not-backup')
  if (file.length < HEADER + HASH) throw new BackupError('damaged')
  const hash = await sha256(file.slice(0, -HASH))
  if (hash.some((b, i) => file[file.length - HASH + i] !== b)) throw new BackupError('damaged')
  if (file[MAGIC.length] > VERSION) throw new BackupError('newer')
}

export async function open(file: Bytes, password: string): Promise<Bytes[]> {
  await checkFile(file)
  const view = new DataView(file.buffer, file.byteOffset, file.byteLength)
  const header = file.slice(0, HEADER)
  const iterations = view.getUint32(MAGIC.length + 1)
  if (iterations < 1 || iterations > MAX_ITERATIONS) throw new BackupError('damaged')
  const key = await deriveKey(password, header.slice(-SALT), iterations)
  const end = file.length - HASH
  const parts: Bytes[] = []
  for (let at = HEADER; at < end; ) {
    if (at + 4 + IV > end) throw new BackupError('damaged')
    const start = at + 4 + IV
    const next = start + view.getUint32(at)
    if (next > end) throw new BackupError('damaged')
    const params = { name: 'AES-GCM', iv: file.slice(at + 4, start), additionalData: aad(header, parts.length, next === end) }
    try {
      parts.push(new Uint8Array(await crypto.subtle.decrypt(params, key, file.slice(start, next))))
    } catch {
      // Bagian pertama menguji kata sandi; kegagalan sesudahnya berarti isi file bermasalah.
      throw new BackupError(parts.length ? 'damaged' : 'password')
    }
    at = next
  }
  if (!parts.length) throw new BackupError('damaged')
  return parts
}

export async function createBackup(password: string, now = new Date(), iterations?: number) {
  const entries = await db.entries.toArray()
  const data: BackupData = { createdAt: now.toISOString(), entries }
  return seal([new TextEncoder().encode(JSON.stringify(data))], password, iterations)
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

export async function readBackup(file: Bytes, password: string): Promise<BackupData> {
  const [json] = await open(file, password)
  let data: BackupData
  try {
    data = JSON.parse(new TextDecoder().decode(json))
  } catch {
    throw new BackupError('damaged')
  }
  if (!data || !isTime(data.createdAt) || !Array.isArray(data.entries)) throw new BackupError('damaged')
  return { createdAt: data.createdAt, entries: data.entries.map(toEntry) }
}

/** Gabungkan dalam satu transaksi: berhasil seluruhnya atau tidak mengubah apa pun. */
export async function mergeBackup(data: BackupData) {
  return db.transaction('rw', db.entries, async () => {
    const current = await db.entries.bulkGet(data.entries.map((e) => e.id))
    const changed = data.entries.filter((e, i) => {
      const old = current[i]
      return !old || Date.parse(e.updatedAt) > Date.parse(old.updatedAt)
    })
    await db.entries.bulkPut(changed)
    const added = data.entries.filter((_, i) => !current[i]).length
    return { added, updated: changed.length - added, same: data.entries.length - changed.length }
  })
}
