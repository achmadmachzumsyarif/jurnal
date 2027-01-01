/** Jam pergantian hari jurnal. Diisi dari pengaturan sebelum tampilan pertama (lihat loadHours). */
let dayStartHour = 4
export const setDayStartHour = (hour: number) => void (dayStartHour = hour)

const pad = (n: number) => String(n).padStart(2, '0')

/**
 * Tanggal jurnal (YYYY-MM-DD, waktu HP). Sebelum jam pergantian, masih dihitung hari kemarin.
 * Satu-satunya tempat yang menentukan "hari ini" di aplikasi.
 */
export function journalDate(now = new Date(), startHour = dayStartHour): string {
  const day = now.getHours() < startHour ? now.getDate() - 1 : now.getDate()
  const d = new Date(now.getFullYear(), now.getMonth(), day)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

export function isDate(value: string | null | undefined): value is string {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const d = toLocal(value)
  return d.getMonth() + 1 === Number(value.slice(5, 7)) && d.getDate() === Number(value.slice(8))
}

function toLocal(date: string) {
  const [y, m, d] = date.split('-').map(Number)
  return new Date(y, m - 1, d)
}

const DAYS = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu']
const MONTHS = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
]

export function dateParts(date: string) {
  const d = toLocal(date)
  const day = DAYS[d.getDay()]
  return { n: d.getDate(), day, dayShort: day.slice(0, 3), month: MONTHS[d.getMonth()], year: d.getFullYear() }
}

/** "Rabu, 27 Januari" */
export function formatDay(date: string) {
  const p = dateParts(date)
  return `${p.day}, ${p.n} ${p.month}`
}

/** "Rabu, 27 Januari 2027" */
export function formatFullDate(date: string) {
  return `${formatDay(date)} ${dateParts(date).year}`
}

/** "06.40", jam sebenarnya menurut HP */
export function formatTime(iso: string) {
  const d = new Date(iso)
  return `${pad(d.getHours())}.${pad(d.getMinutes())}`
}

export const WEEKDAYS = DAYS.map((d) => d.slice(0, 3))

/** Geser bulan YYYY-MM sebanyak `n` bulan. */
export function addMonths(month: string, n: number) {
  const [y, m] = month.split('-').map(Number)
  const d = new Date(y, m - 1 + n, 1)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`
}

/** Semua tanggal dalam satu bulan, diawali kotak kosong (null) sampai hari pertamanya. Minggu di kiri. */
export function monthGrid(month: string): (string | null)[] {
  const [y, m] = month.split('-').map(Number)
  const total = new Date(y, m, 0).getDate()
  return [
    ...Array<null>(new Date(y, m - 1, 1).getDay()).fill(null),
    ...Array.from({ length: total }, (_, i) => `${month}-${pad(i + 1)}`),
  ]
}

/** Geser tanggal YYYY-MM-DD sebanyak `n` hari. */
export function addDays(date: string, n: number) {
  const d = toLocal(date)
  d.setDate(d.getDate() + n)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/** Hari Minggu pada minggu yang memuat `date`. */
export const weekStart = (date: string) => addDays(date, -toLocal(date).getDay())

/** "17-23 Januari" atau "27 Des-2 Jan" */
export function formatRange(from: string, to: string) {
  const [a, b] = [dateParts(from), dateParts(to)]
  return a.month === b.month ? `${a.n}-${b.n} ${b.month}` : `${a.n} ${a.month.slice(0, 3)}-${b.n} ${b.month.slice(0, 3)}`
}

/** Lembar mana yang dibuka lebih dulu. Lewat tengah malam sebelum hari berganti masih Malam. */
export function sheetPart(eveningHour: number, now = new Date(), startHour = dayStartHour): 'pagi' | 'malam' {
  const h = now.getHours()
  return h >= startHour && h < eveningHour ? 'pagi' : 'malam'
}
