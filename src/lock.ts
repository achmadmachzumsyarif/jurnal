import { useSyncExternalStore } from 'react'
import { flushSync } from 'react-dom'
import { dropKey, LockedError } from './cipher'
import { settled } from './pending'
import { rememberSearch } from './search'
import { clearToast, hasFailed, showToast, retryFailed } from './toast'
import { disableVault, enableVault, finishSealing, getVault, unlockVault } from './vault'

/** 'off': tanpa kunci. 'locking': layar sudah tertutup, tulisan terakhir sedang disimpan. */
type Status = 'off' | 'open' | 'locking' | 'locked' | 'failed'

const IDLE_MS = 5 * 60_000
const CHECK_MS = 5_000

let status: Status = 'off'
let lastActive = Date.now()
const listeners = new Set<() => void>()

function set(next: Status) {
  status = next
  listeners.forEach((l) => l())
}

export function useLock() {
  return useSyncExternalStore((l) => {
    listeners.add(l)
    return () => listeners.delete(l)
  }, () => status)
}

/** Dipanggil sebelum tampilan pertama. */
export async function startLock() {
  // Selama aplikasi terbuka, tandai tab ini agar kunci tidak diubah saat ada tab lain.
  void navigator.locks?.request('jurnal-terbuka', { mode: 'shared' }, () => new Promise(() => {}))
  try {
    if (await getVault()) {
      dropKey('locked')
      status = 'locked'
    }
  } catch {
    dropKey('locked')
    status = 'failed'
  }

  const touch = () => {
    // Ketukan pertama setelah lama ditinggal tidak boleh memperpanjang waktu.
    if (!expired()) lastActive = Date.now()
  }
  for (const type of ['pointerdown', 'pointermove', 'keydown', 'input', 'scroll']) window.addEventListener(type, touch, { capture: true, passive: true })
  const check = () => {
    if (expired()) void lock()
    // Saat ditinggalkan, isi disembunyikan agar tidak sempat terlihat sebelum terkunci.
    document.documentElement.classList.toggle('away', status === 'open' && document.visibilityState === 'hidden')
  }
  setInterval(check, CHECK_MS)
  document.addEventListener('visibilitychange', check)
  window.addEventListener('pageshow', check)
}

const expired = () => Math.abs(Date.now() - lastActive) >= IDLE_MS

export async function lock() {
  if (status !== 'open') return
  // Menutup halaman membuat Editor dan isian menyimpan tulisan terakhirnya.
  flushSync(() => set('locking'))
  await settled()
  dropKey('locked')
  rememberSearch()
  // Memuat ulang mengosongkan memori. Jika ada tulisan yang gagal disimpan, jangan: tulisan itu hanya ada di memori.
  if (!hasFailed() && navigator.serviceWorker?.controller) window.location.reload()
  else set('locked')
}

function opened() {
  lastActive = Date.now()
  set('open')
}

export async function unlock(password: string) {
  await unlockVault(password)
  opened()
  if (hasFailed()) void retryFailed()
  finishSealing().catch((e) => {
    if (!(e instanceof LockedError)) showToast({ text: 'Sebagian foto belum terenkripsi. Akan dicoba lagi saat jurnal dibuka.' })
  })
}

export class OtherTab extends Error {}

async function onlyTab() {
  const held = (await navigator.locks?.query())?.held ?? []
  if (held.filter((l) => l.name === 'jurnal-terbuka').length > 1) throw new OtherTab()
  // "Urungkan" yang masih tampil menyimpan isi dalam bentuk lama.
  clearToast()
}

export async function enableLock(password: string, onProgress: (done: number, total: number) => void) {
  await onlyTab()
  await enableVault(password, onProgress).catch(async (e) => {
    // Teks sudah terenkripsi tetapi foto terputus: kunci tetap aktif, sisanya dilanjutkan nanti.
    if (await getVault()) opened()
    throw e
  })
  opened()
}

export async function disableLock(password: string, onProgress: (done: number, total: number) => void) {
  await onlyTab()
  try {
    await disableVault(password, onProgress)
  } catch (e) {
    void finishSealing().catch(() => {})
    throw e
  }
  set('off')
}
