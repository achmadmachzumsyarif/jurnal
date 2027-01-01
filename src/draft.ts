import { db } from './db'
import { isBlank, saveEntry, trashEntry, type DraftValue } from './entries'

export type SaveStatus = 'idle' | 'saving' | 'saved' | 'error'

const IDLE_MS = 1000
const MAX_WAIT_MS = 5000

/**
 * Simpan otomatis untuk satu catatan yang sedang dibuka di Editor.
 * Hidup terpisah dari komponen, sehingga penyimpanan terakhir tetap selesai saat Editor ditutup.
 */
export class Draft {
  value: DraftValue
  status: SaveStatus
  photoCount = 0
  onStatus: () => void = () => {}

  private dirty = false
  private stored: boolean
  /** Isi terpanjang yang pernah ada: yang masuk Sampah jika catatan dikosongkan. */
  private fullest: DraftValue | null
  private idleTimer?: ReturnType<typeof setTimeout>
  private maxTimer?: ReturnType<typeof setTimeout>
  private queue: Promise<void> = Promise.resolve()

  constructor(readonly id: string, value: DraftValue, stored: boolean) {
    this.value = value
    this.stored = stored
    this.fullest = stored && !isBlank(value) ? value : null
    this.status = stored ? 'saved' : 'idle'
  }

  /** Catatan yang sudah tersimpan, tetapi isinya sekarang dikosongkan. */
  get emptied() {
    return this.stored && isBlank(this.value) && !this.photoCount
  }

  /** Foto pertama ikut membuat catatannya. */
  markStored() {
    this.stored = true
    if (!this.dirty) this.setStatus('saved')
  }

  change(patch: Partial<DraftValue>) {
    this.value = { ...this.value, ...patch }
    this.dirty = true
    const size = (v: DraftValue) => v.title.length + v.body.length
    if (!isBlank(this.value) && (!this.fullest || size(this.value) >= size(this.fullest))) this.fullest = this.value
    this.setStatus('saving')
    clearTimeout(this.idleTimer)
    this.idleTimer = setTimeout(() => void this.flush(), IDLE_MS)
    this.maxTimer ??= setTimeout(() => void this.flush(), MAX_WAIT_MS)
  }

  /** Simpan sekarang. Tidak pernah melempar galat; periksa `status`. */
  flush(): Promise<void> {
    this.clearTimers()
    this.queue = this.queue.then(() => this.write())
    return this.queue
  }

  /** Dipanggil saat Editor ditutup. */
  async finish(): Promise<'kept' | 'trashed' | 'nothing' | 'error'> {
    await this.flush()
    if (this.status === 'error') return 'error'
    if (!isBlank(this.value)) return 'kept'
    if (!this.stored) return 'nothing'
    try {
      const kept = await db.transaction('rw', db.entries, db.photos, async () => {
        if (await db.photos.where('entryId').equals(this.id).count()) return true
        // Hanya pernah berisi foto, dan fotonya sudah dihapus: tidak ada yang perlu masuk Sampah.
        if (!this.fullest) await db.entries.delete(this.id)
        return false
      })
      if (kept) return 'kept'
      if (!this.fullest) return 'nothing'
      await saveEntry(this.id, { ...this.fullest, entryDate: this.value.entryDate })
      return (await trashEntry(this.id)) ? 'trashed' : 'nothing'
    } catch {
      this.setStatus('error')
      this.dirty = true
      return 'error'
    }
  }

  private async write() {
    if (!this.dirty) return
    const snapshot = this.value
    this.dirty = false
    try {
      if (await saveEntry(this.id, snapshot)) this.stored = true
      if (!this.dirty) this.setStatus(this.stored ? 'saved' : 'idle')
    } catch {
      this.dirty = true
      this.setStatus('error')
    }
  }

  private clearTimers() {
    clearTimeout(this.idleTimer)
    clearTimeout(this.maxTimer)
    this.maxTimer = undefined
  }

  private setStatus(status: SaveStatus) {
    this.status = status
    this.onStatus()
  }
}
