import { Component, useEffect, type ReactNode } from 'react'
import { isDate } from './date'
import { purgeTrash } from './entries'
import { Beranda } from './pages/Beranda'
import { Cadangkan } from './pages/Cadangkan'
import { Cari } from './pages/Cari'
import { Editor } from './pages/Editor'
import { Hari } from './pages/Hari'
import { Kalender } from './pages/Kalender'
import { Pengaturan } from './pages/Pengaturan'
import { Pulihkan } from './pages/Pulihkan'
import { Sampah } from './pages/Sampah'
import { usePath } from './router'
import { showToast, useToast } from './toast'

function Page({ path }: { path: string }) {
  const url = new URL(path, 'http://x')
  const [, name, arg] = url.pathname.split('/')
  if (name === 'tulis' && arg) return <Editor key={arg} id={arg} date={url.searchParams.get('tanggal')} />
  if (name === 'hari' && isDate(arg)) return <Hari key={arg} date={arg} />
  if (name === 'kalender') return <Kalender month={url.searchParams.get('bulan')} />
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

/** Galat database atau tampilan selalu terlihat, bukan layar kosong. */
class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError = () => ({ failed: true })
  render() {
    if (!this.state.failed) return this.props.children
    return (
      <main className="page">
        <section className="glass empty" role="alert">
          <h1>Jurnal tidak bisa dibuka</h1>
          <p>Penyimpanan di HP ini gagal dibaca. Periksa ruang kosong dan pastikan tidak memakai mode samaran. Jangan hapus data Chrome.</p>
          <button type="button" className="primary" onClick={() => window.location.reload()}>Coba lagi</button>
        </section>
      </main>
    )
  }
}

export function App() {
  const path = usePath()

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
      <ToastBar raised={path === '/' || path === '/pengaturan' || path === '/cari' || path.startsWith('/kalender')} />
    </ErrorBoundary>
  )
}
