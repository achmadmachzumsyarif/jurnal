import { setDayStartHour } from './date'
import { db } from './db'

const DAY_MS = 86_400_000
export const REMIND_AFTER_DAYS = 14
const CLOSED_FOR_DAYS = 3

export async function getSetting(key: 'lastBackupAt' | 'reminderClosedAt') {
  const value = (await db.settings.get(key))?.value
  return typeof value === 'string' ? value : null
}

export const setSetting = (key: 'lastBackupAt' | 'reminderClosedAt', value: string) => db.settings.put({ key, value })

/** Teks pengingat cadangan, atau null jika belum perlu. */
export async function backupReminder(now = new Date()): Promise<string | null> {
  const age = (iso: string) => Math.floor((now.getTime() - Date.parse(iso)) / DAY_MS)
  const closed = await getSetting('reminderClosedAt')
  if (closed && age(closed) < CLOSED_FOR_DAYS) return null
  const last = await getSetting('lastBackupAt')
  if (last) return age(last) > REMIND_AFTER_DAYS ? `Cadangan terakhir ${age(last)} hari lalu.` : null
  // Belum pernah mencadangkan: hitung dari catatan pertama yang ditulis.
  let first: string | null = null
  await db.entries.each((e) => {
    if (!e.deletedAt && (!first || e.createdAt < first)) first = e.createdAt
  })
  return first && age(first) > REMIND_AFTER_DAYS ? 'Jurnal belum pernah dicadangkan.' : null
}

export const DAY_START_CHOICES = [0, 2, 3, 4, 5]
export const EVENING_CHOICES = [12, 15, 17, 19]
const HOURS = { dayStartHour: 4, eveningHour: 15 }

async function getHour(key: keyof typeof HOURS) {
  const value = (await db.settings.get(key))?.value
  return typeof value === 'number' ? value : HOURS[key]
}
export const getEveningHour = () => getHour('eveningHour')
export const getDayStartHour = () => getHour('dayStartHour')

export async function setHour(key: keyof typeof HOURS, hour: number) {
  await db.settings.put({ key, value: hour })
  if (key === 'dayStartHour') setDayStartHour(hour)
}

/** Dipanggil sebelum tampilan pertama, karena journalDate() harus bisa dipakai langsung. */
export async function loadHours() {
  try {
    setDayStartHour(await getDayStartHour())
  } catch {
    // Galat penyimpanan ditampilkan oleh halaman yang dibuka; sementara itu pakai jam bawaan.
  }
}

const FRESH_MS = 60 * 60_000

/**
 * Syarat sebelum jurnal dienkripsi: cadangan dibuat paling lama satu jam lalu, dan tidak ada yang berubah sesudahnya.
 * 'empty' jika belum ada isi yang perlu dicadangkan.
 */
export async function backupIsFresh(now = new Date()): Promise<boolean | 'empty'> {
  const [entries, sheets, habits] = [await db.entries.toArray(), await db.sheets.toArray(), await db.habitList.count()]
  if (!entries.length && !sheets.length && !habits) return 'empty'
  const last = await getSetting('lastBackupAt')
  if (!last || now.getTime() - Date.parse(last) > FRESH_MS) return false
  return [...entries, ...sheets].every((x) => Date.parse(x.updatedAt) <= Date.parse(last))
}
