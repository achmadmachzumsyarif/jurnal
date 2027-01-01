import { useSyncExternalStore } from 'react'
import { flushSync } from 'react-dom'

interface NavState {
  depth: number
  from: string | null
}

const listeners = new Set<() => void>()
const notify = () => listeners.forEach((l) => l())
window.addEventListener('popstate', notify)
window.addEventListener('hashchange', notify)

const currentPath = () => window.location.hash.slice(1) || '/'
const navState = (): NavState => (window.history.state as NavState | null) ?? { depth: 0, from: null }

export function usePath() {
  return useSyncExternalStore((l) => {
    listeners.add(l)
    return () => listeners.delete(l)
  }, currentPath)
}

/**
 * Pindah halaman secara sinkron. Ini perlu agar fokus ke kolom isi terjadi di dalam ketukan
 * yang sama; kalau tidak, Android tidak memunculkan papan ketik.
 */
export function go(path: string, { replace = false } = {}) {
  const s = navState()
  if (replace) window.history.replaceState(s, '', `#${path}`)
  else window.history.pushState({ depth: s.depth + 1, from: currentPath() } satisfies NavState, '', `#${path}`)
  flushSync(notify)
}

/** Kembali ke halaman sebelumnya, atau ke `fallback` jika aplikasi dibuka langsung di halaman ini. */
export function back(fallback = '/') {
  if (navState().depth > 0) window.history.back()
  else go(fallback, { replace: true })
}

/** Tutup halaman ini dan tampilkan `path`, tanpa menumpuk halaman yang sama di riwayat. */
export function closeTo(path: string) {
  if (navState().from === path) window.history.back()
  else go(path, { replace: true })
}

const freshIds = new Set<string>()

export function writeNew(date: string) {
  const id = crypto.randomUUID()
  freshIds.add(id)
  go(`/tulis/${id}?tanggal=${date}`)
}

/** Benar jika id baru saja dibuat lewat tombol Tulis, jadi pasti belum ada di database. */
export const isFresh = (id: string) => freshIds.has(id)
export const markOpened = (id: string) => void freshIds.delete(id)

/** Buka Cerita di Editor. Jika belum ada isinya, Editor membuatnya sebagai Cerita tanggal itu. */
export function openStory(id: string, date: string, fresh: boolean) {
  if (fresh) freshIds.add(id)
  go(`/tulis/${id}?tanggal=${date}&cerita=1`)
}
