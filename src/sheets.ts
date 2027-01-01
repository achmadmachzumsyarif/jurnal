import { addDays, weekStart } from './date'
import { db, type Habit, type Sheet, type SheetItem, type SheetTask } from './db'

export const MAX_JOY = 8
export const HAPPY_FROM = 6

const id = (): string => crypto.randomUUID()

/** Yang perlu ditawarkan ke Lembar berikutnya. Urutannya: Untuk besok, tugas belum selesai, sisa tawaran lama. */
function offers(s: Sheet): SheetItem[] {
  const all = [...s.tomorrow, ...s.tasks.filter((t) => !t.done), ...s.carry]
  return all.map(({ id, text }) => ({ id, text }))
}

export const activeHabits = async () =>
  (await db.habitList.toArray()).filter((h) => h.active).sort((a, b) => a.order - b.order)

const previousSheet = (date: string) => db.sheets.where('date').below(date).last()
const nextSheet = (date: string) => db.sheets.where('date').above(date).first()

/** Lembar untuk tanggal yang belum punya: belum disimpan sampai pengguna mengubah sesuatu. */
async function blankSheet(date: string): Promise<Sheet> {
  const habits = (await activeHabits()).map(({ id, name }) => ({ id, name, done: false }))
  // Jika sudah ada Lembar sesudahnya, tawaran lama sudah ada di sana. Jangan ditawarkan dua kali.
  const previous = (await nextSheet(date)) ? undefined : await previousSheet(date)
  return { date, carry: previous ? offers(previous) : [], dump: [], tasks: [], tomorrow: [], joy: null, habits, updatedAt: '' }
}

export const loadSheet = (date: string) =>
  db.transaction('r', db.sheets, db.habitList, async () => (await db.sheets.get(date)) ?? blankSheet(date))

/**
 * Ubah Lembar dalam satu transaksi. Jika sudah ada Lembar sesudahnya, tawarannya ikut disesuaikan,
 * misalnya saat "Untuk besok" baru ditambahkan belakangan ke Lembar kemarin.
 */
export async function editSheet(date: string, change: (s: Sheet) => void, now = new Date()) {
  await db.transaction('rw', db.sheets, db.habitList, async () => {
    const before = (await db.sheets.get(date)) ?? (await blankSheet(date))
    const after = structuredClone(before)
    change(after)
    if (JSON.stringify(after) === JSON.stringify(before)) return
    await db.sheets.put({ ...after, updatedAt: now.toISOString() })

    const next = await nextSheet(date)
    if (!next) return
    const was = new Set(offers(before).map((o) => o.id))
    const is = new Set(offers(after).map((o) => o.id))
    const known = new Set([...next.carry, ...next.tasks].map((x) => x.id))
    const added = offers(after).filter((o) => !was.has(o.id) && !known.has(o.id))
    const carry = [...next.carry.filter((c) => !was.has(c.id) || is.has(c.id)), ...added]
    if (added.length || carry.length !== next.carry.length) await db.sheets.put({ ...next, carry, updatedAt: now.toISOString() })
  })
}

const task = (text: string, taskId: string = id()): SheetTask => ({ id: taskId, text, done: false, when: null })

// Perubahan Lembar. Semuanya dipakai lewat editSheet().
export const acceptCarry = (itemId: string) => (s: Sheet) => {
  const item = s.carry.find((c) => c.id === itemId)
  if (!item) return
  s.carry = s.carry.filter((c) => c !== item)
  s.tasks.unshift(task(item.text, item.id))
}
export const skipCarry = (itemId: string) => (s: Sheet) => void (s.carry = s.carry.filter((c) => c.id !== itemId))
export const unskipCarry = (item: SheetItem) => (s: Sheet) => {
  if (!s.carry.some((c) => c.id === item.id)) s.carry.unshift(item)
}
export const addDump = (text: string) => (s: Sheet) => void s.dump.push({ id: id(), text, taskId: null })
export const dumpToTask = (dumpId: string, taskId: string) => (s: Sheet) => {
  const note = s.dump.find((d) => d.id === dumpId)
  if (!note || note.taskId) return
  note.taskId = taskId
  s.tasks.unshift(task(note.text, taskId))
}
export const addTask = (text: string) => (s: Sheet) => void s.tasks.push(task(text))
export const updateTask = (taskId: string, patch: Partial<Omit<SheetTask, 'id'>>) => (s: Sheet) => {
  const t = s.tasks.find((x) => x.id === taskId)
  if (t) Object.assign(t, patch)
}
export const removeTask = (taskId: string) => (s: Sheet) => {
  s.tasks = s.tasks.filter((t) => t.id !== taskId)
  for (const d of s.dump) if (d.taskId === taskId) d.taskId = null
}
export const addTomorrow = (text: string) => (s: Sheet) => void s.tomorrow.push({ id: id(), text })
export const setItems = (list: 'dump' | 'tomorrow', itemId: string, text: string | null) => (s: Sheet) => {
  const items = s[list] as SheetItem[]
  const i = items.findIndex((x) => x.id === itemId)
  if (i < 0) return
  if (text === null) items.splice(i, 1)
  else items[i].text = text
}
export const setJoy = (joy: number | null) => (s: Sheet) => void (s.joy = joy)
export const toggleHabit = (habitId: string) => (s: Sheet) => {
  const h = s.habits.find((x) => x.id === habitId)
  if (h) h.done = !h.done
}

/** Irisan ke-`slice` (1-8) diketuk; irisan terakhir yang terisi berkurang satu. */
export const tapJoy = (slice: number) => (s: Sheet) => void (s.joy = s.joy === slice ? slice - 1 : slice)

export const morningFilled = (s?: Sheet) => !!s && (s.dump.length > 0 || s.tasks.length > 0)
export const eveningFilled = (s?: Sheet) => !!s && (s.joy !== null || s.tomorrow.length > 0 || s.habits.some((h) => h.done))
export const sheetFilled = (s?: Sheet) => morningFilled(s) || eveningFilled(s)

/** Tujuh Lembar minggu yang memuat `date`, Minggu sampai Sabtu. */
export async function weekSheets(date: string) {
  const start = weekStart(date)
  return db.sheets.bulkGet(Array.from({ length: 7 }, (_, i) => addDays(start, i)))
}

export const habitWeek = (week: (Sheet | undefined)[], habitId: string) =>
  week.map((s) => !!s?.habits.find((h) => h.id === habitId)?.done)

// ---- Daftar kebiasaan ----

/** Lembar hari ini ikut berubah; lembar hari sebelumnya tidak. */
async function changeHabits(today: string, change: () => Promise<void>) {
  await db.transaction('rw', db.habitList, db.sheets, async () => {
    await change()
    const sheet = await db.sheets.get(today)
    if (!sheet) return
    const active = await activeHabits()
    const old = new Map(sheet.habits.map((h) => [h.id, h]))
    const habits = active.map(({ id, name }) => ({ id, name, done: old.get(id)?.done ?? false }))
    // Yang sudah dicentang hari ini tetap tercatat walaupun kebiasaannya dihapus.
    const kept = sheet.habits.filter((h) => h.done && !active.some((a) => a.id === h.id))
    await db.sheets.put({ ...sheet, habits: [...habits, ...kept], updatedAt: new Date().toISOString() })
  })
}

/** Mengembalikan false jika sudah ada. Yang pernah dihapus diaktifkan lagi, sehingga riwayatnya menyambung. */
export async function addHabit(name: string, today: string) {
  let added = true
  await changeHabits(today, async () => {
    const list = await db.habitList.toArray()
    const order = Math.max(0, ...list.map((h) => h.order)) + 1
    const same = list.filter((h) => h.name.toLowerCase() === name.toLowerCase())
    if (same.some((h) => h.active)) added = false
    else if (same.length) await db.habitList.update(same[0].id, { name, order, active: true })
    else await db.habitList.add({ id: id(), name, order, active: true })
  })
  return added
}
export const updateHabit = (habitId: string, patch: Partial<Pick<Habit, 'name' | 'active'>>, today: string) =>
  changeHabits(today, async () => void (await db.habitList.update(habitId, patch)))

// ---- Rekap ----

export async function weekRecap(today: string) {
  const start = addDays(weekStart(today), -7)
  const sheets = await weekSheets(start)
  const stories = await db.entries
    .where('[entryDate+createdAt]')
    .between([start], [addDays(start, 7)])
    .filter((e) => e.source === 'lembar' && !e.deletedAt)
    .toArray()
  const days = sheets.map((s, i) => {
    const date = addDays(start, i)
    return { date, joy: s?.joy ?? null, story: stories.find((e) => e.entryDate === date)?.body.trim() || null, filled: sheetFilled(s) || stories.some((e) => e.entryDate === date) }
  })
  const scores = days.flatMap((d) => (d.joy === null ? [] : [d.joy]))
  const names = new Map<string, string>()
  for (const s of sheets) for (const h of s?.habits ?? []) names.set(h.id, h.name)
  return {
    start,
    days,
    scored: scores.length,
    average: scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : null,
    habits: [...names].map(([habitId, name]) => ({ id: habitId, name, week: habitWeek(sheets, habitId) })),
  }
}
