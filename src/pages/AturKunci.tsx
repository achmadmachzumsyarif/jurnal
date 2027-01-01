import { useLiveQuery } from 'dexie-react-hooks'
import { useState, type FormEvent } from 'react'
import { disableLock, enableLock, lock, OtherTab, useLock } from '../lock'
import { PageHead } from '../PageHead'
import { MIN_PASSWORD } from '../password'
import { PasswordField } from '../PasswordField'
import { go } from '../router'
import { backupIsFresh } from '../settings'
import { showToast } from '../toast'
import { changePassword, WrongPassword } from '../vault'

const problem = (password: string, repeat: string) =>
  password.length < MIN_PASSWORD ? `Kata sandi minimal ${MIN_PASSWORD} huruf atau angka.` : password !== repeat ? 'Kedua kata sandi belum sama.' : ''

function useTask(failText: string) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const run = async (task: () => Promise<void>) => {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await task()
    } catch (e) {
      setError(
        e instanceof WrongPassword ? 'Kata sandi salah. Coba lagi.'
        : e instanceof OtherTab ? 'Jurnal juga terbuka di tempat lain. Tutup tab Chrome yang membuka jurnal, lalu coba lagi.'
        : failText,
      )
    } finally {
      setBusy(false)
    }
  }
  return { busy, error, setError, run }
}

const Shown = ({ shown, onChange }: { shown: boolean; onChange: (v: boolean) => void }) => (
  <label className="check"><input type="checkbox" checked={shown} onChange={(e) => onChange(e.target.checked)} />Tampilkan kata sandi</label>
)

export function AturKunci() {
  const status = useLock()
  return (
    <main className="page">
      <PageHead title="Kunci aplikasi" fallback="/pengaturan" />
      {status === 'off' ? <Enable /> : <Manage />}
    </main>
  )
}

function Enable() {
  const fresh = useLiveQuery(() => backupIsFresh())
  const [saved, setSaved] = useState(false)
  const [understood, setUnderstood] = useState(false)
  const [password, setPassword] = useState('')
  const [repeat, setRepeat] = useState('')
  const [shown, setShown] = useState(false)
  const [progress, setProgress] = useState('')
  const { busy, error, setError, run } = useTask('Kunci gagal dipasang. Periksa ruang kosong di HP, lalu coba lagi.')

  if (fresh === undefined) return null
  if (fresh === false)
    return (
      <section className="glass panel">
        <h2>Cadangkan dulu</h2>
        <p>Semua isi jurnal akan dienkripsi. Sebelum itu, buat cadangan baru supaya jurnal tetap aman kalau ada yang salah.</p>
        <button type="button" className="primary" onClick={() => go('/cadangkan')}>Buat cadangan baru</button>
      </section>
    )

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const wrong = problem(password, repeat)
    if (wrong) return setError(wrong)
    void run(async () => {
      await enableLock(password, (done, total) => setProgress(`Mengenkripsi foto ${done + 1} dari ${total}…`))
      showToast({ text: 'Kunci aktif' })
    })
  }

  return (
    <form className="glass panel" onSubmit={submit}>
      <p>Jurnal akan meminta kata sandi setiap kali dibuka, dan setelah 5 menit tidak dipakai.</p>
      <p className="error">Kalau kata sandi ini lupa, jurnal di HP ini tidak bisa dibuka oleh siapa pun. Catat di tempat aman.</p>
      <PasswordField label="Kata sandi jurnal" autoComplete="new-password" value={password} shown={shown} onChange={setPassword} />
      <PasswordField label="Ketik sekali lagi" autoComplete="new-password" value={repeat} shown={shown} onChange={setRepeat} />
      <Shown shown={shown} onChange={setShown} />
      {fresh === true && (
        <label className="check"><input type="checkbox" checked={saved} onChange={(e) => setSaved(e.target.checked)} />File cadangan baru sudah tersimpan, dan kata sandinya saya catat</label>
      )}
      <label className="check"><input type="checkbox" checked={understood} onChange={(e) => setUnderstood(e.target.checked)} />Saya mengerti kata sandi yang lupa tidak bisa dipulihkan</label>
      {error && <p role="alert" className="error">{error}</p>}
      <button type="submit" className="primary" disabled={busy || !understood || (fresh === true && !saved)}>{busy ? progress || 'Mengenkripsi…' : 'Aktifkan kunci'}</button>
      {busy && <p role="status" className="soft">Jangan tutup aplikasi sampai selesai.</p>}
    </form>
  )
}

function Manage() {
  return (
    <>
      <section className="glass panel">
        <h2>Kunci aktif</h2>
        <p>Jurnal meminta kata sandi setiap kali dibuka, dan setelah 5 menit tidak dipakai.</p>
        <button type="button" className="primary" onClick={() => void lock()}>Kunci sekarang</button>
      </section>
      <Change />
      <Disable />
    </>
  )
}

function Change() {
  const [old, setOld] = useState('')
  const [password, setPassword] = useState('')
  const [repeat, setRepeat] = useState('')
  const [shown, setShown] = useState(false)
  const { busy, error, setError, run } = useTask('Kata sandi gagal diganti. Kata sandi lama masih berlaku.')
  const submit = (e: FormEvent) => {
    e.preventDefault()
    const wrong = problem(password, repeat)
    if (wrong) return setError(wrong)
    void run(async () => {
      await changePassword(old, password)
      setOld('')
      setPassword('')
      setRepeat('')
      showToast({ text: 'Kata sandi diganti' })
    })
  }
  return (
    <form className="glass panel" aria-label="Ganti kata sandi" onSubmit={submit}>
      <h2>Ganti kata sandi</h2>
      <PasswordField label="Kata sandi sekarang" autoComplete="current-password" value={old} shown={shown} onChange={setOld} />
      <PasswordField label="Kata sandi baru" autoComplete="new-password" value={password} shown={shown} onChange={setPassword} />
      <PasswordField label="Ketik sekali lagi" autoComplete="new-password" value={repeat} shown={shown} onChange={setRepeat} />
      <Shown shown={shown} onChange={setShown} />
      {error && <p role="alert" className="error">{error}</p>}
      <button type="submit" className="secondary" disabled={busy || !old}>{busy ? 'Mengganti…' : 'Ganti kata sandi'}</button>
    </form>
  )
}

function Disable() {
  const [password, setPassword] = useState('')
  const [shown, setShown] = useState(false)
  const [progress, setProgress] = useState('')
  const { busy, error, run } = useTask('Kunci gagal dimatikan dan masih aktif. Periksa ruang kosong di HP, lalu coba lagi.')
  const submit = (e: FormEvent) => {
    e.preventDefault()
    void run(async () => {
      await disableLock(password, (done, total) => setProgress(`Membuka foto ${done + 1} dari ${total}…`))
      showToast({ text: 'Kunci dimatikan' })
    })
  }
  return (
    <form className="glass panel" aria-label="Matikan kunci" onSubmit={submit}>
      <h2>Matikan kunci</h2>
      <p>Isi jurnal tidak lagi dienkripsi, dan siapa pun yang memegang HP ini bisa membacanya.</p>
      <PasswordField label="Kata sandi jurnal" autoComplete="current-password" value={password} shown={shown} onChange={setPassword} />
      <Shown shown={shown} onChange={setShown} />
      {error && <p role="alert" className="error">{error}</p>}
      <button type="submit" className="secondary" disabled={busy || !password}>{busy ? progress || 'Mematikan…' : 'Matikan kunci'}</button>
    </form>
  )
}
