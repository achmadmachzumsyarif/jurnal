import Dexie, { type EntityTable } from 'dexie'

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
}

export interface Setting {
  key: string
  value: unknown
}

export const db = new Dexie('jurnal', {
  // Data dipastikan tertulis ke penyimpanan HP sebelum dianggap tersimpan.
  chromeTransactionDurability: 'strict',
}) as Dexie & {
  entries: EntityTable<Entry, 'id'>
  settings: EntityTable<Setting, 'key'>
}

// Jangan mengubah versi yang sudah dipakai. Tambahkan db.version(2) dan seterusnya.
db.version(1).stores({
  entries: 'id, [entryDate+createdAt], deletedAt',
  settings: 'key',
})
