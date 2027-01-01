import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { journalDate } from '../date'
import type { Habit } from '../db'
import { track } from '../pending'
import { PageHead } from '../PageHead'
import { DAY_START_CHOICES, EVENING_CHOICES, getDayStartHour, getEveningHour, setHour } from '../settings'
import { AddForm, EditText } from '../SheetDialogs'
import { activeHabits, addHabit, updateHabit } from '../sheets'
import { showToast } from '../toast'

const clock = (hour: number) => `${String(hour).padStart(2, '0')}.00`

export function AturLembar() {
  const habits = useLiveQuery(activeHabits)
  const dayStart = useLiveQuery(getDayStartHour)
  const evening = useLiveQuery(getEveningHour)
  const [editing, setEditing] = useState<string | null>(null)

  const attempt = (work: () => Promise<unknown>, text = 'Perubahan gagal disimpan') =>
    track(work()).catch(() => showToast({ text, action: { label: 'Coba lagi', run: () => void attempt(work, text) } }))

  const add = (name: string) =>
    void attempt(async () => {
      if (!(await addHabit(name, journalDate()))) showToast({ text: `${name} sudah ada` })
    })
  const update = (h: Habit, patch: Partial<Pick<Habit, 'name' | 'active'>>) => attempt(() => updateHabit(h.id, patch, journalDate()))
  const remove = async (h: Habit) => {
    await attempt(async () => {
      await updateHabit(h.id, { active: false }, journalDate())
      showToast({ text: 'Kebiasaan dihapus', action: { label: 'Urungkan', run: () => void update(h, { active: true }).then(() => showToast({ text: 'Kebiasaan dikembalikan' })) } })
    })
  }

  return (
    <main className="page">
      <PageHead title="Atur Lembar" fallback="/pengaturan" />
      <section className="glass habits-panel" aria-label="Kebiasaan">
        <h2>Kebiasaan</h2>
        <p>Tiga atau empat sudah cukup. Lembar lama tidak ikut berubah.</p>
        {habits?.map((h) => (
          <div key={h.id}>
            {editing === h.id ? (
              <EditText label="Nama kebiasaan" value={h.name} autoFocus onChange={(name) => void update(h, { name })} />
            ) : (
              <span>{h.name}</span>
            )}
            {editing === h.id ? (
              <button type="button" className="text-button" onClick={() => setEditing(null)}>Selesai</button>
            ) : (
              <>
                <button type="button" className="text-button" aria-label={`Ubah ${h.name}`} onClick={() => setEditing(h.id)}>Ubah</button>
                <button type="button" className="text-button" aria-label={`Hapus ${h.name}`} onClick={() => void remove(h)}>Hapus</button>
              </>
            )}
          </div>
        ))}
        <AddForm label="Kebiasaan baru" placeholder="Kebiasaan baru" onAdd={add} />
      </section>
      <section className="glass list settings" aria-label="Waktu">
        <label className="setting">
          <span>
            <span>Hari berganti</span>
            <small>Lembar lewat tengah malam tetap masuk hari yang sama</small>
          </span>
          {dayStart !== undefined && (
            <select value={dayStart} onChange={(e) => { const hour = Number(e.target.value); void attempt(() => setHour('dayStartHour', hour)) }}>
              {DAY_START_CHOICES.map((h) => <option key={h} value={h}>{clock(h)}</option>)}
            </select>
          )}
        </label>
        <label className="setting">
          <span>
            <span>Lembar malam mulai</span>
            <small>Sebelum jam ini, yang terbuka Lembar pagi</small>
          </span>
          {evening !== undefined && (
            <select value={evening} onChange={(e) => { const hour = Number(e.target.value); void attempt(() => setHour('eveningHour', hour)) }}>
              {EVENING_CHOICES.map((h) => <option key={h} value={h}>{clock(h)}</option>)}
            </select>
          )}
        </label>
      </section>
    </main>
  )
}
