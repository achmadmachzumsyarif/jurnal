import { useState, type FormEvent } from 'react'
import { BackupError, checkFile, mergeBackup, readBackup, type BackupData } from '../backup'
import { formatFullDate, formatTime, journalDate } from '../date'
import { PageHead } from '../PageHead'
import { PasswordField } from '../PasswordField'
import { go } from '../router'

const MESSAGES = {
  'not-backup': 'Ini bukan file cadangan Jurnal. Pilih file yang namanya diawali "jurnal-cadangan".',
  damaged: 'File cadangan ini rusak atau tidak lengkap. Coba unduh ulang, atau pakai cadangan lain.',
  newer: 'Cadangan ini dibuat oleh versi aplikasi yang lebih baru. Perbarui aplikasi dulu.',
  password: 'Kata sandi salah. Coba lagi.',
}
const message = (e: unknown) => (e instanceof BackupError ? MESSAGES[e.kind] : 'File gagal dibaca. Coba lagi.')

export function Pulihkan() {
  const [file, setFile] = useState<File | null>(null)
  const [password, setPassword] = useState('')
  const [shown, setShown] = useState(false)
  const [data, setData] = useState<BackupData | null>(null)
  const [done, setDone] = useState<Awaited<ReturnType<typeof mergeBackup>> | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const run = async (task: () => Promise<void>, fail = message) => {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await task()
    } catch (e) {
      setError(fail(e))
    } finally {
      setBusy(false)
    }
  }

  const pick = (picked: File | undefined) => {
    if (!picked) return
    setFile(null)
    setPassword('')
    void run(async () => {
      await checkFile(picked)
      setFile(picked)
    })
  }
  const unlock = (e: FormEvent) => {
    e.preventDefault()
    void run(async () => {
      setData(await readBackup(file!, password))
      setPassword('')
    })
  }
  const merge = () =>
    run(async () => setDone(await mergeBackup(data!)), () => 'Gagal memulihkan. Tidak ada yang diubah. Periksa ruang kosong di HP, lalu coba lagi.')

  const trashed = data?.entries.filter((e) => e.deletedAt).length ?? 0
  const alert = error && <p role="alert" className="error">{error}</p>

  return (
    <main className="page">
      <PageHead title="Pulihkan" fallback="/pengaturan" />
      {done ? (
        <section className="glass panel">
          <h2>Selesai dipulihkan</h2>
          <p role="status">{done.added} catatan ditambahkan, {done.updated} diperbarui, {done.same} tidak berubah.{done.photos > 0 && ` ${done.photos} foto ditambahkan.`}{done.sheets > 0 && ` ${done.sheets} Lembar dipulihkan.`}</p>
          <button type="button" className="primary" onClick={() => go('/', { replace: true })}>Ke Beranda</button>
        </section>
      ) : data ? (
        <section className="glass panel">
          <h2>Periksa dulu isinya</h2>
          <dl>
            <div><dt>Dibuat</dt><dd>{formatFullDate(journalDate(new Date(data.createdAt), 0))}, {formatTime(data.createdAt)}</dd></div>
            <div><dt>Catatan</dt><dd>{data.entries.length - trashed}</dd></div>
            <div><dt>Foto</dt><dd>{data.photos.length}</dd></div>
            <div><dt>Lembar</dt><dd>{data.sheets.length}</dd></div>
            <div><dt>Di Sampah</dt><dd>{trashed}</dd></div>
          </dl>
          <p>Isinya digabung dengan jurnal di HP ini. Tidak ada catatan yang dihapus. Kalau ada catatan yang sama, versi terbaru yang dipakai.</p>
          {alert}
          <button type="button" className="primary" disabled={busy} onClick={() => void merge()}>{busy ? 'Memulihkan…' : 'Pulihkan sekarang'}</button>
          <button type="button" className="text-button center" disabled={busy} onClick={() => { setData(null); setFile(null) }}>Pilih file lain</button>
        </section>
      ) : (
        <form className="glass panel" onSubmit={unlock}>
          <p>Pilih file cadangan dari Google Drive atau folder Download.</p>
          <label className="secondary file-button">
            {file ? 'Ganti file' : 'Pilih file'}
            {/* Tanpa accept: sebagian aplikasi mengubah jenis file, sehingga filenya bisa tidak terlihat. */}
            <input type="file" aria-label="File cadangan" onChange={(e) => { pick(e.target.files?.[0]); e.target.value = '' }} />
          </label>
          {file && (
            <>
              <p className="soft file-name">{file.name}</p>
              <PasswordField label="Kata sandi cadangan" autoComplete="current-password" value={password} shown={shown} onChange={setPassword} />
              <label className="check"><input type="checkbox" checked={shown} onChange={(e) => setShown(e.target.checked)} />Tampilkan kata sandi</label>
            </>
          )}
          {alert}
          {file && <button type="submit" className="primary" disabled={busy || !password}>{busy ? 'Membuka…' : 'Buka cadangan'}</button>}
        </form>
      )}
    </main>
  )
}
