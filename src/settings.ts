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
