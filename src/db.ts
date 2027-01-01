import Dexie, { type EntityTable } from 'dexie'
import { cipher } from './cipher'

export interface Entry {
  id: string
  /** YYYY-MM-DD, tanggal jurnal lokal */
  entryDate: string
  title: string
  body: string
  source: 'editor' | 'lembar'
  tags: string[]
  createdAt: string
  updatedAt: string
  deletedAt: string | null
  /** Urutan dari atas di tanggal itu, hanya ada jika pernah diatur dengan menyeret. */
  position?: number
}

export interface Photo {
  id: string
  /** Catatan pemilik foto. Tanggal foto mengikuti entryDate catatan ini. */
  entryId: string
  /** JPEG, sisi terpanjang 1600 px */
  blob: Blob
  /** JPEG persegi 240 px untuk Kalender dan daftar */
  thumb: Blob
  createdAt: string
  /** Benar jika blob dan thumb terenkripsi. Tampilkan lewat openPhoto(). */
  sealed?: boolean
}

/** Hanya terisi jika pengguna memilih sampul sendiri. */
export interface DayCover {
  entryDate: string
  photoId: string
}

export interface SheetItem {
  id: string
  text: string
}

export interface SheetTask extends SheetItem {
  done: boolean
  when: string | null
}

/** Lembar: bullet journal satu hari. Cerita hari ini disimpan di entries. */
export interface Sheet {
  date: string
  /** Tawaran "Dari sebelumnya" yang belum dijawab */
  carry: SheetItem[]
  dump: (SheetItem & { taskId: string | null })[]
  tasks: SheetTask[]
  tomorrow: SheetItem[]
  /** 0-8; null berarti belum diisi */
  joy: number | null
  /** Salinan daftar kebiasaan pada hari itu */
  habits: { id: string; name: string; done: boolean }[]
  updatedAt: string
}

export interface Habit {
  id: string
  name: string
  order: number
  active: boolean
}

export interface Setting {
  key: string
  value: unknown
}

export const db = new Dexie('jurnal', {
  // Data dipastikan tertulis ke penyimpanan HP sebelum dianggap tersimpan.
  chromeTransactionDurability: 'strict',
  // Tidak ada salinan isi jurnal yang tertinggal di memori setelah terkunci.
  cache: 'disabled',
}) as Dexie & {
  entries: EntityTable<Entry, 'id'>
  settings: EntityTable<Setting, 'key'>
  photos: EntityTable<Photo, 'id'>
  dayCovers: EntityTable<DayCover, 'entryDate'>
  sheets: EntityTable<Sheet, 'date'>
  habitList: EntityTable<Habit, 'id'>
}

// Jangan mengubah versi yang sudah dipakai. Tambahkan db.version(2) dan seterusnya.
db.version(1).stores({
  entries: 'id, [entryDate+createdAt], deletedAt',
  settings: 'key',
})

// Hanya menambah tabel; catatan yang sudah ada tidak disentuh.
db.version(2).stores({
  photos: 'id, entryId',
  dayCovers: 'entryDate',
})

db.version(3).stores({
  sheets: 'date',
  habitList: 'id',
})

// Kunci aplikasi: kolomnya sama, tetapi isinya bisa terenkripsi (lihat cipher.ts).
db.version(4).stores({})

db.use(cipher)
