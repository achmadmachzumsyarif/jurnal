import { Component, useEffect, type ReactNode } from 'react'
import { isDate } from './date'
import { purgeTrash } from './entries'
import { useLock } from './lock'
import { AturKunci } from './pages/AturKunci'
import { AturLembar } from './pages/AturLembar'
import { Beranda } from './pages/Beranda'
import { Cadangkan } from './pages/Cadangkan'
import { Cari } from './pages/Cari'
import { Editor } from './pages/Editor'
import { Hari } from './pages/Hari'
import { Kalender } from './pages/Kalender'
import { Kunci } from './pages/Kunci'
import { Lembar } from './pages/Lembar'
import { Pengaturan } from './pages/Pengaturan'
import { Pulihkan } from './pages/Pulihkan'
import { Rekap } from './pages/Rekap'
import { Sampah } from './pages/Sampah'
import { usePath } from './router'
import { showToast, useToast } from './toast'

function Page({ path }: { path: string }) {
  const url = new URL(path, 'http://x')
  const [, name, arg] = url.pathname.split('/')
  if (name === 'tulis' && arg) return <Editor key={arg} id={arg} date={url.searchParams.get('tanggal')} story={url.searchParams.has('cerita')} />
  if (name === 'hari' && isDate(arg)) return <Hari date={arg} />
  if (name === 'kalender') return <Kalender month={url.searchParams.get('bulan')} />
  if (name === 'lembar') return <Lembar date={url.searchParams.get('tanggal')} part={url.searchParams.get('bagian')} />
  if (name === 'atur-lembar') return <AturLembar />
  if (name === 'rekap') return <Rekap />
  if (name === 'kunci') return <AturKunci />
  if (name === 'cari') return <Cari />
  if (name === 'pengaturan') return <Pengaturan />
  if (name === 'cadangkan') return <Cadangkan />
  if (name === 'pulihkan') return <Pulihkan />
  if (name === 'sampah') return <Sampah />
  return <Beranda />
}

function ToastBar({ raised }: { raised: boolean }) {
  const toast = useToast()
  return (
    <div className={raised ? 'bottom raised' : 'bottom'} role="status">
      {toast && (
        <div className="toast">
          <span>{toast.text}</span>
          {toast.action && <button type="button" onClick={toast.action.run}>{toast.action.label}</button>}
        </div>
      )}
    </div>
  )
}

const Broken = () => (
  <main className="page">
    <section className="glass empty" role="alert">
      <h1>Jurnal tidak bisa dibuka</h1>
      <p>Penyimpanan di HP ini gagal dibaca. Periksa ruang kosong dan pastikan tidak memakai mode samaran. Jangan hapus data Chrome.</p>
      <button type="button" className="primary" onClick={() => window.location.reload()}>Coba lagi</button>
    </section>
  </main>
)

/** Galat database atau tampilan selalu terlihat, bukan layar kosong. */
class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError = () => ({ failed: true })
  render() {
    if (!this.state.failed) return this.props.children
    return <Broken />
  }
}

export function App() {
  const status = useLock()
  if (status === 'failed') return <Broken />
  return status === 'off' || status === 'open' ? <Opened /> : <Kunci />
}

function Opened() {
  const path = usePath()

  // Setelah pindah halaman, pembaca layar mulai dari judulnya, bukan dari tempat yang sudah hilang.
  const pathname = path.split('?')[0]
  useEffect(() => {
    if (document.activeElement && document.activeElement !== document.body) return
    const title = [...document.querySelectorAll<HTMLElement>('h1')].find((h) => !h.closest('[inert]'))
    title?.setAttribute('tabindex', '-1')
    title?.focus({ preventScroll: true })
  }, [pathname])

  useEffect(() => {
    const purge = () => {
      if (document.visibilityState === 'visible') purgeTrash().catch(() => showToast({ text: 'Sampah gagal dibersihkan' }))
    }
    purge()
    document.addEventListener('visibilitychange', purge)
    return () => document.removeEventListener('visibilitychange', purge)
  }, [])

  return (
    <ErrorBoundary>
      <Page path={path} />
      <ToastBar raised={path === '/' || path === '/pengaturan' || path === '/cari' || path.startsWith('/kalender') || path.startsWith('/lembar')} />
    </ErrorBoundary>
  )
}
