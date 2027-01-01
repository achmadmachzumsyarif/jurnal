import { gcm } from '@noble/ciphers/aes.js'
import type { DBCore, DBCoreCursor, Middleware } from 'dexie'

/*
 * Enkripsi isi jurnal dengan satu kunci data acak (AES-256-GCM).
 *
 * Teks dienkripsi di antara Dexie dan IndexedDB, sehingga bagian lain aplikasi tidak berubah.
 * Enkripsinya harus sinkron: transaksi IndexedDB berakhir sendiri jika menunggu WebCrypto.
 * Foto besar memakai WebCrypto, di luar transaksi (lihat sealPhoto dan openPhoto).
 */
type Bytes = Uint8Array<ArrayBuffer>
type Row = Record<string, unknown>

const IV = 12

/** Yang tetap terbaca: id, tanggal, dan waktu. Sisanya masuk ke kolom `box`. */
const PLAIN: Record<string, string[]> = {
  entries: ['id', 'entryDate', 'createdAt', 'updatedAt', 'deletedAt'],
  sheets: ['date', 'updatedAt'],
  habitList: ['id'],
}
export const SEALED_TABLES = Object.keys(PLAIN)

export class LockedError extends Error {
  constructor() {
    super('Jurnal terkunci')
  }
}

interface Keys {
  raw: Bytes
  web: CryptoKey
}

/** 'off': tanpa kunci. 'locked': ada kunci, belum dibuka. */
let mode: 'off' | 'locked' | 'open' = 'off'
let keys: Keys | null = null

export const currentKey = () => keys?.web ?? null

export async function setKey(raw: Bytes) {
  const web = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt'])
  keys = { raw: raw.slice(), web }
  mode = 'open'
}
export function dropKey(next: 'off' | 'locked') {
  keys?.raw.fill(0)
  keys = null
  mode = next
}
/** Hanya untuk mematikan kunci: baca dengan kunci, tulis tanpa enkripsi. */
export const writePlain = (on: boolean) => void (mode = on ? 'off' : 'open')

const text = new TextEncoder()
const bytesOf = (s: string) => text.encode(s) as Bytes

/** Baris yang masih terbaca padahal kunci aktif; disapu setelah jurnal dibuka. */
const plainRows = new WeakSet<object>()
export const isPlainRow = (row: object) => plainRows.has(row)

const aadOf = (table: string, row: Row) => bytesOf(`${table}:${String(row[PLAIN[table][0]])}`)

function sealRow(table: string, row: Row): Row {
  if (mode === 'off') return row
  if (!keys) throw new LockedError()
  const plain: Row = {}
  const secret: Row = {}
  for (const [k, v] of Object.entries(row)) (PLAIN[table].includes(k) ? plain : secret)[k] = v
  const iv = crypto.getRandomValues(new Uint8Array(IV))
  const sealed = gcm(keys.raw, iv, aadOf(table, row)).encrypt(bytesOf(JSON.stringify(secret)))
  const box = new Uint8Array(IV + sealed.length)
  box.set(iv)
  box.set(sealed, IV)
  return { ...plain, box }
}

function openRow<T>(table: string, row: T): T {
  if (!row || typeof row !== 'object') return row
  const { box, ...plain } = row as Row
  if (!(box instanceof Uint8Array)) {
    if (keys) plainRows.add(row)
    return row
  }
  if (!keys) throw new LockedError()
  const data = gcm(keys.raw, box.subarray(0, IV), aadOf(table, plain)).decrypt(box.subarray(IV))
  return { ...plain, ...JSON.parse(new TextDecoder().decode(data)) }
}

function openCursor(table: string, cursor: DBCoreCursor): DBCoreCursor {
  let raw: unknown
  let opened: unknown
  return Object.create(cursor, {
    value: {
      get() {
        if (cursor.value !== raw) {
          raw = cursor.value
          opened = openRow(table, raw)
        }
        return opened
      },
    },
  })
}

export const cipher: Middleware<DBCore> = {
  stack: 'dbcore',
  name: 'jurnal-enkripsi',
  create: (core) => ({
    ...core,
    table(name) {
      const table = core.table(name)
      if (!PLAIN[name]) return table
      const open = <T,>(row: T) => openRow(name, row)
      return {
        ...table,
        get: async (req) => open(await table.get(req)),
        getMany: async (req) => (await table.getMany(req)).map(open),
        query: async (req) => {
          const res = await table.query(req)
          return req.values === false ? res : { ...res, result: res.result.map(open) }
        },
        openCursor: async (req) => {
          const cursor = await table.openCursor(req)
          return cursor && req.values !== false ? openCursor(name, cursor) : cursor
        },
        mutate: (req) => {
          if (req.type !== 'add' && req.type !== 'put') return table.mutate(req)
          // changeSpec dan updates berisi teks asli; `values` sudah lengkap tanpa keduanya.
          const { changeSpec: _, updates: __, ...rest } = req as typeof req & { changeSpec?: unknown; updates?: unknown }
          return table.mutate({ ...rest, values: req.values.map((v) => sealRow(name, v)) } as typeof req)
        },
      }
    },
  }),
}

// ---- Foto ----

interface Picture {
  id: string
  blob: Blob
  thumb: Blob
  /** Benar jika blob dan thumb terenkripsi */
  sealed?: boolean
}
type Part = 'blob' | 'thumb'

const params = (id: string, part: Part, iv: Bytes) => ({ name: 'AES-GCM', iv, additionalData: bytesOf(`photos:${id}:${part}`) })

/** Enkripsi foto jika kunci aktif. Panggil sebelum memulai transaksi. */
export async function sealPhoto<T extends Picture>(photo: T): Promise<T> {
  if (mode === 'off' || photo.sealed) return photo
  const key = currentKey()
  if (!key) throw new LockedError()
  const seal = async (part: Part) => {
    const iv = crypto.getRandomValues(new Uint8Array(IV))
    return new Blob([iv, await crypto.subtle.encrypt(params(photo.id, part, iv), key, await photo[part].arrayBuffer())])
  }
  return { ...photo, blob: await seal('blob'), thumb: await seal('thumb'), sealed: true }
}

/** Isi foto atau thumbnail yang bisa ditampilkan. */
export async function openPhoto(photo: Picture, part: Part): Promise<Blob> {
  if (!photo.sealed) return photo[part]
  const key = currentKey()
  if (!key) throw new LockedError()
  const data = new Uint8Array(await photo[part].arrayBuffer())
  return new Blob([await crypto.subtle.decrypt(params(photo.id, part, data.slice(0, IV)), key, data.slice(IV))], { type: 'image/jpeg' })
}
