import { currentKey, dropKey, isPlainRow, LockedError, openPhoto, SEALED_TABLES, sealPhoto, setKey, writePlain } from './cipher'
import { db } from './db'
import { deriveKey, ITERATIONS } from './password'
import { settled } from './pending'

/** Kunci data acak, dibungkus dengan kunci dari kata sandi. Mengganti kata sandi cukup membungkus ulang. */
interface Vault {
  version: 1
  iterations: number
  salt: Uint8Array<ArrayBuffer>
  iv: Uint8Array<ArrayBuffer>
  wrapped: Uint8Array<ArrayBuffer>
}

export class WrongPassword extends Error {}

const additionalData = new TextEncoder().encode('jurnal-kunci-1')
const random = (n: number) => crypto.getRandomValues(new Uint8Array(n))

async function wrap(raw: Uint8Array<ArrayBuffer>, password: string, iterations: number): Promise<Vault> {
  const salt = random(16)
  const iv = random(12)
  const key = await deriveKey(password, salt, iterations)
  const wrapped = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData }, key, raw))
  return { version: 1, iterations, salt, iv, wrapped }
}

async function unwrap(vault: Vault, password: string) {
  const key = await deriveKey(password, vault.salt, vault.iterations)
  try {
    return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: vault.iv, additionalData }, key, vault.wrapped))
  } catch {
    throw new WrongPassword()
  }
}

export const getVault = async () => (await db.settings.get('vault'))?.value as Vault | undefined

async function keyFrom(password: string) {
  const vault = await getVault()
  if (!vault) throw new Error('Kunci belum dipasang')
  return unwrap(vault, password)
}

const sealedTables = () => SEALED_TABLES.map((t) => db.table(t))

/** Tulis ulang semua baris tabel teks, lalu baca lagi untuk memastikan isinya sama. Dipakai di dalam transaksi. */
async function rewrite(before = () => {}) {
  const all = []
  for (const t of sealedTables()) all.push(await t.toArray())
  before()
  for (const [i, t] of sealedTables().entries()) {
    await t.bulkPut(all[i])
    const again = new Map((await t.toArray()).map((row) => [row.id ?? row.date, row]))
    for (const row of all[i]) if (!same(row, again.get(row.id ?? row.date))) throw new Error('Isi berubah setelah ditulis ulang')
  }
}

const same = (a: Record<string, unknown>, b?: Record<string, unknown>) => {
  const sorted = (o: Record<string, unknown>) => JSON.stringify(Object.entries(o).sort(([x], [y]) => (x < y ? -1 : 1)))
  return !!b && sorted(a) === sorted(b)
}

type Progress = (done: number, total: number) => void

/** Ubah foto satu per satu. Aman terputus: sisanya dilanjutkan saat jurnal dibuka lagi. */
async function convertPhotos(toSealed: boolean, onProgress: Progress = () => {}) {
  const key = currentKey()
  const ids = await db.photos.filter((p) => !!p.sealed !== toSealed).primaryKeys()
  for (const [i, id] of ids.entries()) {
    onProgress(i, ids.length)
    if (currentKey() !== key) throw new LockedError()
    const photo = await db.photos.get(id)
    if (!photo) continue
    const next = toSealed
      ? await sealPhoto(photo)
      : { ...photo, blob: await openPhoto(photo, 'blob'), thumb: await openPhoto(photo, 'thumb'), sealed: false }
    await db.transaction('rw', db.photos, async () => {
      if (await db.photos.get(id)) await db.photos.put(next)
    })
  }
}

/** Pasang kunci. Semua teks dienkripsi dalam satu transaksi: berhasil seluruhnya atau tidak berubah. */
export async function enableVault(password: string, onProgress?: Progress, iterations = ITERATIONS) {
  await settled()
  const raw = random(32)
  const vault = await wrap(raw, password, iterations)
  await unwrap(vault, password)
  await setKey(raw)
  raw.fill(0)
  try {
    await db.transaction('rw', [...sealedTables(), db.settings], async () => {
      if (await getVault()) throw new Error('Kunci sudah dipasang')
      await rewrite()
      await db.settings.put({ key: 'vault', value: vault })
    })
  } catch (e) {
    dropKey('off')
    throw e
  }
  await convertPhotos(true, onProgress)
}

/** Lepas kunci. Kuncinya baru dihapus setelah semua isi terbaca lagi. */
export async function disableVault(password: string, onProgress?: Progress) {
  await settled()
  await keyFrom(password)
  await convertPhotos(false, onProgress)
  try {
    await db.transaction('rw', [...sealedTables(), db.settings], async () => {
      await rewrite(() => writePlain(true))
      await db.settings.delete('vault')
    })
  } catch (e) {
    writePlain(false)
    throw e
  }
  dropKey('off')
}

export async function changePassword(old: string, next: string, iterations = ITERATIONS) {
  const raw = await keyFrom(old)
  const vault = await wrap(raw, next, iterations)
  await unwrap(vault, next)
  await db.settings.put({ key: 'vault', value: vault })
  raw.fill(0)
}

export async function unlockVault(password: string) {
  const raw = await keyFrom(password)
  await setKey(raw)
  raw.fill(0)
}

/** Enkripsi sisa yang masih terbaca, misalnya karena aplikasi tertutup saat kunci dipasang. */
export async function finishSealing() {
  for (const t of sealedTables()) {
    await db.transaction('rw', t, async () => {
      const plain = (await t.toArray()).filter(isPlainRow)
      if (plain.length) await t.bulkPut(plain)
    })
  }
  await convertPhotos(true)
}
