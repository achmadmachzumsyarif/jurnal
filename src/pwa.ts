import { useSyncExternalStore } from 'react'

interface InstallEvent extends Event {
  prompt(): Promise<{ outcome: 'accepted' | 'dismissed' }>
}

interface State {
  install: InstallEvent | null
  /** null: belum diketahui atau tidak didukung */
  persisted: boolean | null
  offlineReady: boolean
}

let state: State = { install: null, persisted: null, offlineReady: false }
const listeners = new Set<() => void>()
function update(patch: Partial<State>) {
  state = { ...state, ...patch }
  listeners.forEach((l) => l())
}

export function usePwa() {
  return useSyncExternalStore((l) => {
    listeners.add(l)
    return () => listeners.delete(l)
  }, () => state)
}

/** Minta Chrome tidak menghapus data jurnal saat ruang penyimpanan menipis. */
export async function askPersist() {
  try {
    const ok = (await navigator.storage.persisted()) || (await navigator.storage.persist())
    update({ persisted: ok })
  } catch {
    // Tidak didukung: status tetap tidak diketahui.
  }
}

export async function install() {
  const event = state.install
  if (!event) return
  update({ install: null }) // Setiap tawaran hanya bisa dipakai sekali.
  await event.prompt()
}

export function startPwa() {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault()
    update({ install: e as InstallEvent })
  })
  window.addEventListener('appinstalled', () => {
    update({ install: null })
    void askPersist()
  })
  void askPersist()
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return
  navigator.serviceWorker.ready.then(() => update({ offlineReady: true }), () => {})
  navigator.serviceWorker.register('./sw.js').catch(() => {
    // Aplikasi tetap berjalan; Pengaturan menunjukkan bahwa mode offline belum siap.
  })
}
