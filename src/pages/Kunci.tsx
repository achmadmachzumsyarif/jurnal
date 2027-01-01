import { useState, type FormEvent } from 'react'
import { lockArt } from '../icons'
import { unlock } from '../lock'
import { WrongPassword } from '../vault'

export function Kunci() {
  const [password, setPassword] = useState('')
  const [shown, setShown] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (busy || !password) return
    setBusy(true)
    setError('')
    try {
      await unlock(password)
    } catch (e) {
      setError(e instanceof WrongPassword ? 'Kata sandi salah. Coba lagi.' : 'Jurnal gagal dibuka. Tutup aplikasi, lalu buka lagi.')
      setBusy(false)
    }
  }

  return (
    <main className="lock-page">
      <form className="glass" onSubmit={submit}>
        {lockArt}
        <h1>Jurnal terkunci</h1>
        <div>
          <label htmlFor="sandi">Kata sandi</label>
          <div className="lock-input">
            <input
              id="sandi" type={shown ? 'text' : 'password'} autoComplete="current-password" autoCapitalize="none" autoCorrect="off" spellCheck={false}
              autoFocus value={password} onChange={(e) => setPassword(e.target.value)}
            />
            <button type="button" onClick={() => setShown(!shown)}>{shown ? 'Sembunyikan' : 'Lihat'}</button>
          </div>
        </div>
        {error && <p role="alert" className="error">{error}</p>}
        <button type="submit" className="primary" disabled={busy || !password}>{busy ? 'Membuka…' : 'Buka jurnal'}</button>
        <p>Kata sandi yang lupa tidak bisa dipulihkan, jadi simpan juga di tempat aman.</p>
      </form>
    </main>
  )
}
