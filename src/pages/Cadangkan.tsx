import { useState, type FormEvent } from 'react'
import { createBackup } from '../backup'
import { backupFile, canShare, downloadFile, shareFile } from '../backupFile'
import { journalDate } from '../date'
import { PageHead } from '../PageHead'
import { MIN_PASSWORD } from '../password'
import { PasswordField } from '../PasswordField'
import { back } from '../router'
import { setSetting } from '../settings'

export function Cadangkan() {
  const [password, setPassword] = useState('')
  const [repeat, setRepeat] = useState('')
  const [shown, setShown] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [note, setNote] = useState('')

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (busy) return
    if (password.length < MIN_PASSWORD) return setError(`Kata sandi minimal ${MIN_PASSWORD} huruf atau angka.`)
    if (password !== repeat) return setError('Kedua kata sandi belum sama.')
    setError('')
    setBusy(true)
    try {
      const now = new Date()
      const made = backupFile(await createBackup(password, now), journalDate(now))
      await setSetting('lastBackupAt', now.toISOString())
      setPassword('')
      setRepeat('')
      setFile(made)
      if (!canShare(made)) download(made)
      else await share(made)
    } catch {
      setError('Cadangan gagal dibuat. Periksa ruang kosong di HP, lalu coba lagi.')
    } finally {
      setBusy(false)
    }
  }

  const share = async (f: File) =>
    setNote((await shareFile(f)) ? 'File sudah diserahkan. Pastikan filenya benar-benar ada di tujuan.' : 'Belum dikirim. Pilih salah satu di bawah.')
  const download = (f: File) => {
    downloadFile(f)
    setNote('File diunduh ke folder Download. Salin juga ke Google Drive, karena file di HP ikut hilang kalau HP rusak.')
  }

  return (
    <main className="page">
      <PageHead title="Cadangkan" fallback="/pengaturan" />
      {file ? (
        <section className="glass panel">
          <h2>Cadangan siap</h2>
          <p role="status">{note || 'Simpan filenya ke Google Drive.'}</p>
          <p className="soft file-name">{file.name}</p>
          {canShare(file) && <button type="button" className="primary" onClick={() => void share(file)}>Bagikan</button>}
          <button type="button" className="secondary" onClick={() => download(file)}>Unduh ke HP</button>
          <button type="button" className="text-button center" onClick={() => back('/pengaturan')}>Selesai</button>
        </section>
      ) : (
        <form className="glass panel" onSubmit={submit}>
          <p>Kata sandi ini mengunci file cadangan. Kalau lupa, filenya <strong>tidak bisa dibuka oleh siapa pun</strong>. Catat di tempat aman.</p>
          <PasswordField label="Kata sandi cadangan" autoComplete="new-password" value={password} shown={shown} onChange={setPassword} />
          <PasswordField label="Ketik sekali lagi" autoComplete="new-password" value={repeat} shown={shown} onChange={setRepeat} />
          <label className="check"><input type="checkbox" checked={shown} onChange={(e) => setShown(e.target.checked)} />Tampilkan kata sandi</label>
          {error && <p role="alert" className="error">{error}</p>}
          <button type="submit" className="primary" disabled={busy}>{busy ? 'Membuat cadangan…' : 'Buat cadangan'}</button>
        </form>
      )}
    </main>
  )
}
