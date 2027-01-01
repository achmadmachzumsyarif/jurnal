import { useSyncExternalStore } from 'react'
import type { Draft } from './draft'
import { restoreEntry, trashEntry } from './entries'

export interface Toast {
  text: string
  action?: { label: string; run: () => void }
}

const SHOW_MS = 6000
let toast: Toast | null = null
let timer: ReturnType<typeof setTimeout> | undefined
/** Catatan yang gagal disimpan setelah Editor ditutup. Ditahan sampai berhasil. */
const failed = new Set<Draft>()
const listeners = new Set<() => void>()

function set(next: Toast | null) {
  toast = next
  listeners.forEach((l) => l())
}

export function useToast() {
  return useSyncExternalStore((l) => {
    listeners.add(l)
    return () => listeners.delete(l)
  }, () => toast)
}

/** Tampilkan pesan sebentar. Kegagalan simpan tidak pernah tertutup pesan lain. */
export function showToast(next: Toast) {
  if (failed.size) return
  clearTimeout(timer)
  set(next)
  timer = setTimeout(() => set(null), SHOW_MS)
}

function showFailed() {
  clearTimeout(timer)
  set(failed.size ? { text: 'Catatan gagal disimpan', action: { label: 'Coba lagi', run: retryFailed } } : null)
}

/** Buka lagi tulisan yang belum tersimpan, bukan versi lama dari database. */
export function takeFailed(id: string) {
  return [...failed].find((d) => d.id === id)
}

export const takeFailedStory = (date: string) =>
  [...failed].find((d) => d.value.source === 'lembar' && d.value.entryDate === date)

const closing = new Set<Promise<void>>()
/** Selesai setelah semua Editor yang baru ditutup menuntaskan simpanan terakhirnya. */
export const draftsSettled = async () => void (await Promise.all(closing))

async function retryFailed() {
  for (const draft of [...failed]) {
    if ((await draft.finish()) !== 'error') failed.delete(draft)
  }
  if (failed.size) showFailed()
  else showToast({ text: 'Catatan tersimpan' })
}

export function trashedToast(id: string) {
  showToast({
    text: 'Dipindah ke Sampah',
    action: {
      label: 'Urungkan',
      run: () =>
        restoreEntry(id).then(
          () => set(null),
          () => showToast({ text: 'Gagal mengurungkan. Coba dari Sampah.' }),
        ),
    },
  })
}

export async function removeEntry(id: string) {
  try {
    if (await trashEntry(id)) trashedToast(id)
  } catch {
    showToast({ text: 'Catatan gagal dihapus' })
  }
}

export async function closeDraft(draft: Draft) {
  const work = settle(draft)
  closing.add(work)
  await work
  closing.delete(work)
}

async function settle(draft: Draft) {
  const result = await draft.finish()
  if (result === 'error') {
    failed.add(draft)
    showFailed()
    return
  }
  if (failed.delete(draft)) showFailed()
  if (result === 'trashed') trashedToast(draft.id)
}
